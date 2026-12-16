import mongoose from 'mongoose';

import { badInput, notFound } from './errors.js';

export const LIMITS = {
  name: 60,
  usernameMin: 3,
  usernameMax: 30,
  passwordMin: 8,
  passwordMax: 128,
  bio: 300,
  postBody: 5000,
  commentBody: 2000,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-z0-9_.]+$/;

const str = (v) => (typeof v === 'string' ? v : '');

function fail(errors) {
  const keys = Object.keys(errors);
  if (keys.length) throw badInput(errors[keys[0]], errors);
}

export function validateRegister(input) {
  const name = str(input.name).trim();
  const username = str(input.username).trim().toLowerCase();
  const email = str(input.email).trim().toLowerCase();
  const password = str(input.password);
  const confirmPassword = str(input.confirmPassword);
  const errors = {};

  if (!name) errors.name = 'Name is required';
  else if (name.length > LIMITS.name) errors.name = `Name must be at most ${LIMITS.name} characters`;

  if (!username) errors.username = 'Username is required';
  else if (username.length < LIMITS.usernameMin || username.length > LIMITS.usernameMax)
    errors.username = `Username must be ${LIMITS.usernameMin}-${LIMITS.usernameMax} characters`;
  else if (!USERNAME_RE.test(username))
    errors.username = 'Username may only contain letters, numbers, "_" and "."';

  if (!email) errors.email = 'Email is required';
  else if (!EMAIL_RE.test(email) || email.length > 254) errors.email = 'Enter a valid email address';

  if (password.length < LIMITS.passwordMin)
    errors.password = `Password must be at least ${LIMITS.passwordMin} characters`;
  else if (password.length > LIMITS.passwordMax)
    errors.password = `Password must be at most ${LIMITS.passwordMax} characters`;
  else if (password !== confirmPassword) errors.confirmPassword = 'Passwords do not match';

  fail(errors);
  return { name, username, email, password };
}

export function validateLogin(login, password) {
  const errors = {};
  if (!str(login).trim()) errors.login = 'Enter your username or email';
  if (!str(password)) errors.password = 'Enter your password';
  fail(errors);
  return { login: str(login).trim().toLowerCase(), password };
}

export function validateProfile(input) {
  const out = {};
  const errors = {};
  if (input.name !== undefined && input.name !== null) {
    out.name = str(input.name).trim();
    if (!out.name) errors.name = 'Name is required';
    else if (out.name.length > LIMITS.name) errors.name = `Name must be at most ${LIMITS.name} characters`;
  }
  if (input.bio !== undefined && input.bio !== null) {
    out.bio = str(input.bio).trim();
    if (out.bio.length > LIMITS.bio) errors.bio = `Bio must be at most ${LIMITS.bio} characters`;
  }
  fail(errors);
  return out;
}

export function cleanBody(body, max, label) {
  const text = str(body).trim();
  if (text.length > max) throw badInput(`${label} must be at most ${max} characters`, { body: `Too long (max ${max})` });
  return text;
}

/** Parses an id argument, throwing NOT_FOUND for malformed ids (they can never match). */
export function toObjectId(id, what = 'Item') {
  if (!mongoose.isObjectIdOrHexString(id)) throw notFound(what);
  return new mongoose.Types.ObjectId(String(id));
}

export function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
