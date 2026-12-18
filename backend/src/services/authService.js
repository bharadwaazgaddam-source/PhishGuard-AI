import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AppError } from '../middleware/errorHandler.js';
import User, { toSafeUser, USER_ROLES } from '../models/User.js';

const BCRYPT_ROUNDS = 12;

function createDefaultUserRepository() {
  return {
    async findByEmailWithPassword(email) {
      return User.findOne({ email }).select('+passwordHash');
    },
    async findByEmail(email) {
      return User.findOne({ email });
    },
    async findById(id) {
      return User.findById(id);
    },
    async create({ name, email, passwordHash, role }) {
      const user = await User.create({ name, email, passwordHash, role });
      return user;
    },
  };
}

/**
 * Create authentication service with injectable repository for testability.
 */
export function createAuthService({
  jwtSecret,
  jwtExpiresIn = '1d',
  userRepository = createDefaultUserRepository(),
} = {}) {
  function signAccessToken(user) {
    if (!jwtSecret) {
      throw new AppError(
        503,
        'AUTH_NOT_CONFIGURED',
        'Authentication service is not configured.',
      );
    }

    return jwt.sign(
      {
        sub: String(user.id || user._id),
        role: user.role,
      },
      jwtSecret,
      { expiresIn: jwtExpiresIn },
    );
  }

  async function register({ name, email, password }) {
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await userRepository.findByEmail(normalizedEmail);
    if (existing) {
      throw new AppError(
        409,
        'EMAIL_ALREADY_EXISTS',
        'An account with this email already exists.',
      );
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    let createdUser;
    try {
      createdUser = await userRepository.create({
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        // Public registration always assigns the least-privilege analyst role
        role: USER_ROLES.ANALYST,
      });
    } catch (err) {
      if (err?.code === 11000) {
        throw new AppError(
          409,
          'EMAIL_ALREADY_EXISTS',
          'An account with this email already exists.',
        );
      }
      throw err;
    }

    const safeUser = toSafeUser(createdUser);
    const token = signAccessToken(safeUser);
    return { user: safeUser, token };
  }

  async function login({ email, password }) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await userRepository.findByEmailWithPassword(normalizedEmail);

    if (!user || !user.passwordHash) {
      throw new AppError(
        401,
        'INVALID_CREDENTIALS',
        'Invalid email or password.',
      );
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      throw new AppError(
        401,
        'INVALID_CREDENTIALS',
        'Invalid email or password.',
      );
    }

    const safeUser = toSafeUser(user);
    const token = signAccessToken(safeUser);
    return { user: safeUser, token };
  }

  return {
    register,
    login,
    findUserById: (id) => userRepository.findById(id),
  };
}
