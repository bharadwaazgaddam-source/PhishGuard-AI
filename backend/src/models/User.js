import mongoose from 'mongoose';

export const USER_ROLES = Object.freeze({
  ANALYST: 'analyst',
  ADMIN: 'admin',
});

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name must not exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      unique: true,
      match: [EMAIL_REGEX, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      default: USER_ROLES.ANALYST,
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        return {
          id: String(ret._id),
          name: ret.name,
          email: ret.email,
          role: ret.role,
        };
      },
    },
  },
);

/**
 * Convert a User document or plain object into a safe public user representation.
 * Guarantees `passwordHash` is never exposed.
 */
export function toSafeUser(user) {
  if (!user) return null;
  return {
    id: String(user.id || user._id),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

const User = mongoose.models.User || mongoose.model('User', userSchema);

export default User;
