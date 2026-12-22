"""Internal passive analysis endpoints protected by X-Internal-API-Key."""

from __future__ import annotations

from email.parser import HeaderParser
import re

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.analyzers import (
    MAX_EML_BYTES,
    analyze_email_auth,
    analyze_eml_content,
    analyze_url_structure,
    defang_url,
    refang_url,
)
from app.ml.pipeline import predict_url
from app.schemas.analyzers import (
    AnalyzeEmailResponse,
    AnalyzeTextRequest,
    AnalyzeUrlRequest,
    AnalyzeUrlResponse,
    UrlAnalysisItem,
)
from app.schemas.predict import PredictResponse
from app.security import verify_internal_api_key

router = APIRouter(prefix="/internal/v1/analyze", tags=["analyze"])

MAX_EXTRACTED_URLS_TO_ANALYZE = 5
_MULTIPART_OVERHEAD_BYTES = 65536
_URL_IN_TEXT_RE = re.compile(r"\b(?:https?|hxxps?)://[^\s<>\"'()]+", re.IGNORECASE)


def _run_url_item(raw_or_defanged_url: str, bundle) -> UrlAnalysisItem:
    refanged = refang_url(raw_or_defanged_url)
    url_res = analyze_url_structure(refanged)
    safe_url = url_res.metadata.get("defanged_url") or defang_url(refanged)

    ml_pred: PredictResponse | None = None
    if bundle is not None and url_res.status == "ok":
        ml_pred = PredictResponse(**predict_url(bundle, refanged))

    return UrlAnalysisItem(
        defanged_url=safe_url,
        url_analysis=url_res,
        ml_available=bundle is not None,
        ml_prediction=ml_pred,
    )


async def _read_bounded_body(request: Request, max_bytes: int) -> bytes:
    """
    Stream request body into memory while enforcing `max_bytes` before buffering.
    Never spools to disk.
    """
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > max_bytes:
                raise HTTPException(
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    detail="Uploaded email exceeds the 5 MiB maximum allowed size.",
                )
        except ValueError:
            pass

    buffer = bytearray()
    async for chunk in request.stream():
        if not chunk:
            continue
        if len(buffer) + len(chunk) > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail="Uploaded email exceeds the 5 MiB maximum allowed size.",
            )
        buffer.extend(chunk)
    return bytes(buffer)


_BOUNDARY_RE = re.compile(r'boundary=(?:"([^"]+)"|([^;\s]+))', re.IGNORECASE)
_NAME_FILE_RE = re.compile(rb'Content-Disposition:[^\r\n]*\bname="?file"?', re.IGNORECASE)


def _extract_eml_bytes_in_memory(raw_body: bytes, content_type: str) -> bytes:
    """
    Extract `.eml` bytes from `multipart/form-data` or raw payload strictly in memory.
    Enforces anchored MIME boundary framing and a valid closing `--boundary--`
    terminator so truncated or mid-line boundary-like payloads are rejected with 400.
    Never uses Starlette UploadFile / SpooledTemporaryFile.
    """
    lower_ct = (content_type or "").lower()
    if "multipart/form-data" not in lower_ct:
        return raw_body

    match = _BOUNDARY_RE.search(content_type)
    if not match:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Malformed multipart/form-data upload: missing boundary.",
        )

    boundary = (match.group(1) or match.group(2)).encode("latin-1", errors="replace")
    if not boundary:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Malformed multipart/form-data upload: empty boundary.",
        )

    delimiter = b"--" + boundary
    if raw_body.startswith(delimiter + b"\r\n"):
        line_sep = b"\r\n"
    elif raw_body.startswith(delimiter + b"\n"):
        line_sep = b"\n"
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Malformed multipart/form-data upload: invalid opening boundary.",
        )

    closing_marker = line_sep + delimiter + b"--"
    if not re.search(re.escape(closing_marker) + rb"[ \t]*\r?\n?$", raw_body):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incomplete multipart/form-data upload: missing closing boundary.",
        )

    # Split strictly on anchored line-prefixed boundaries so mid-line matches are ignored
    inner = raw_body[len(delimiter) + len(line_sep) :]
    anchored_next = line_sep + delimiter
    parts = inner.split(anchored_next)

    if len(parts) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Malformed multipart/form-data upload: missing part terminator.",
        )

    # Last element after closing `--boundary--` must only be `--` + optional trailing whitespace
    closing_tail = parts[-1]
    if not closing_tail.startswith(b"--") or closing_tail[2:].strip(b" \t\r\n"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Malformed multipart/form-data upload: invalid closing delimiter.",
        )

    header_sep = b"\r\n\r\n" if line_sep == b"\r\n" else b"\n\n"
    for part in parts[:-1]:
        if part.startswith(b"--"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Malformed multipart/form-data upload: unexpected closing delimiter.",
            )
        if header_sep not in part:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Malformed multipart/form-data upload: truncated part headers.",
            )
        header_block, body_block = part.split(header_sep, 1)
        if _NAME_FILE_RE.search(header_block):
            return body_block

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Multipart upload must include a 'file' field.",
    )


@router.post(
    "/url",
    response_model=AnalyzeUrlResponse,
    dependencies=[Depends(verify_internal_api_key)],
)
def analyze_url_endpoint(payload: AnalyzeUrlRequest, request: Request) -> AnalyzeUrlResponse:
    """
    Run passive URL structural analysis and (when loaded) deterministic ML classification.
    Zero-execution policy: never fetches, crawls, or resolves DNS for the URL.
    """
    url_res = analyze_url_structure(payload.url)
    bundle = getattr(request.app.state, "model_bundle", None)

    ml_pred: PredictResponse | None = None
    if bundle is not None and url_res.status == "ok":
        ml_pred = PredictResponse(**predict_url(bundle, refang_url(payload.url)))

    return AnalyzeUrlResponse(
        status="ok" if url_res.status == "ok" else "invalid",
        url_analysis=url_res,
        ml_available=bundle is not None,
        ml_prediction=ml_pred,
    )


@router.post(
    "/eml",
    response_model=AnalyzeEmailResponse,
    dependencies=[Depends(verify_internal_api_key)],
)
async def analyze_eml_endpoint(request: Request) -> AnalyzeEmailResponse:
    """
    Parse `.eml` email bytes strictly in memory with a 5 MiB limit.
    Analyzes headers (auth posture) and at most 5 unique extracted URLs.
    """
    content_type = request.headers.get("content-type", "")
    stream_cap = (
        MAX_EML_BYTES + _MULTIPART_OVERHEAD_BYTES
        if "multipart/form-data" in content_type.lower()
        else MAX_EML_BYTES
    )
    raw_body = await _read_bounded_body(request, stream_cap)
    eml_bytes = _extract_eml_bytes_in_memory(raw_body, content_type)

    if len(eml_bytes) > MAX_EML_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Uploaded email exceeds the 5 MiB maximum allowed size.",
        )

    mime_res = analyze_eml_content(eml_bytes, max_bytes=MAX_EML_BYTES)
    if mime_res.status != "ok":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=mime_res.metadata.get("error") or mime_res.summary,
        )

    auth_headers = [
        ("Authentication-Results", val)
        for val in mime_res.metadata.get("authentication_results_headers", [])
    ]
    auth_res = analyze_email_auth(auth_headers)

    extracted_urls: list[str] = mime_res.metadata.get("extracted_urls", [])
    bundle = getattr(request.app.state, "model_bundle", None)
    limited_urls = extracted_urls[:MAX_EXTRACTED_URLS_TO_ANALYZE]
    url_analyses = [_run_url_item(u, bundle) for u in limited_urls]

    return AnalyzeEmailResponse(
        status="ok",
        mime_analysis=mime_res,
        auth_analysis=auth_res,
        url_analyses=url_analyses,
        total_urls_detected=len(extracted_urls),
        urls_analyzed_count=len(url_analyses),
        ml_available=bundle is not None,
    )


@router.post(
    "/text",
    response_model=AnalyzeEmailResponse,
    dependencies=[Depends(verify_internal_api_key)],
)
def analyze_text_endpoint(
    payload: AnalyzeTextRequest,
    request: Request,
) -> AnalyzeEmailResponse:
    """
    Passively inspect raw email text and optional supplied headers.
    Extracts at most 5 unique URLs and never performs DNS lookups.
    """
    header_pairs: list[tuple[str, str]] = []
    if payload.raw_headers:
        parsed_headers = HeaderParser().parsestr(payload.raw_headers)
        header_pairs = list(parsed_headers.items())

    auth_res = analyze_email_auth(header_pairs)

    raw_candidates = _URL_IN_TEXT_RE.findall(payload.body)
    seen: set[str] = set()
    unique_urls: list[str] = []
    for raw in raw_candidates:
        cleaned = raw.rstrip(".,;:!?)]>'\"")
        safe = defang_url(refang_url(cleaned))
        if safe and safe not in seen:
            seen.add(safe)
            unique_urls.append(safe)

    bundle = getattr(request.app.state, "model_bundle", None)
    limited_urls = unique_urls[:MAX_EXTRACTED_URLS_TO_ANALYZE]
    url_analyses = [_run_url_item(u, bundle) for u in limited_urls]

    return AnalyzeEmailResponse(
        status="ok",
        mime_analysis=None,
        auth_analysis=auth_res,
        url_analyses=url_analyses,
        total_urls_detected=len(unique_urls),
        urls_analyzed_count=len(url_analyses),
        ml_available=bundle is not None,
    )
