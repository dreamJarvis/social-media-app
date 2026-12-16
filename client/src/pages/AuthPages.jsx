import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation } from '@apollo/client/react';
import { Eye, EyeOff } from 'lucide-react';

import { LOGIN, REGISTER } from '../graphql.js';
import { useAuth } from '../auth.jsx';
import { errorMessage, fieldErrors } from '../lib/errors.js';
import { Logo } from '../components/Header.jsx';
import { Spinner } from '../components/ui.jsx';

function Field({ name, label, error, type = 'text', ...rest }) {
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <div className="field-box">
        <input
          id={name}
          name={name}
          type={isPassword && show ? 'text' : type}
          placeholder={label}
          aria-label={label}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${name}-error` : undefined}
          {...rest}
        />
        {isPassword && (
          <button type="button" className="icon-btn sm reveal" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {error && (
        <div className="field-error" id={`${name}-error`}>
          {error}
        </div>
      )}
    </div>
  );
}

function AuthShell({ children }) {
  return (
    <div className="auth-page">
      <div className="auth-hero">
        <div className="auth-brand">
          <Logo size={56} />
          <span>pingle</span>
        </div>
        <p>Share what&apos;s on your mind with the people you follow, and keep up with what they&apos;re sharing.</p>
      </div>
      <div className="auth-panel">{children}</div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const [values, setValues] = useState({ login: '', password: '' });
  const [errors, setErrors] = useState({});
  const [loginMutation, { loading }] = useMutation(LOGIN);

  const onChange = (e) => setValues((v) => ({ ...v, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      const { data } = await loginMutation({ variables: values });
      await login(data.login.token);
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(Object.keys(fields).length ? fields : { general: errorMessage(err) });
    }
  };

  return (
    <AuthShell>
      <form className="card auth-card" onSubmit={submit} noValidate>
        <Field name="login" label="Username or email" value={values.login} onChange={onChange} error={errors.login} autoComplete="username" autoFocus />
        <Field name="password" label="Password" type="password" value={values.password} onChange={onChange} error={errors.password} autoComplete="current-password" />
        {errors.general && <div className="form-error">{errors.general}</div>}
        <button type="submit" className="btn btn-primary btn-block btn-xl" disabled={loading}>
          {loading ? <Spinner size={20} /> : 'Log in'}
        </button>
        <div className="divider" />
        <Link to="/register" className="btn btn-success btn-lg center-self">
          Create new account
        </Link>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { login } = useAuth();
  const [values, setValues] = useState({ name: '', username: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [register, { loading }] = useMutation(REGISTER);

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: name === 'username' ? value.toLowerCase().replace(/\s/g, '') : value }));
    if (errors[name]) setErrors(({ [name]: _, ...rest }) => rest);
  };

  const submit = async (e) => {
    e.preventDefault();
    const local = {};
    if (values.password && values.password !== values.confirmPassword) local.confirmPassword = 'Passwords do not match';
    if (Object.keys(local).length) return setErrors(local);
    setErrors({});
    try {
      const { data } = await register({ variables: { input: values } });
      await login(data.register.token);
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(Object.keys(fields).length ? fields : { general: errorMessage(err) });
    }
  };

  return (
    <AuthShell>
      <form className="card auth-card" onSubmit={submit} noValidate>
        <div className="auth-card-head">
          <h1>Create a new account</h1>
          <p className="muted">It&apos;s quick and easy.</p>
        </div>
        <div className="divider" />
        <Field name="name" label="Full name" value={values.name} onChange={onChange} error={errors.name} autoComplete="name" autoFocus />
        <Field name="username" label="Username" value={values.username} onChange={onChange} error={errors.username} autoComplete="username" />
        <Field name="email" label="Email address" type="email" value={values.email} onChange={onChange} error={errors.email} autoComplete="email" />
        <Field name="password" label="New password (8+ characters)" type="password" value={values.password} onChange={onChange} error={errors.password} autoComplete="new-password" />
        <Field name="confirmPassword" label="Confirm password" type="password" value={values.confirmPassword} onChange={onChange} error={errors.confirmPassword} autoComplete="new-password" />
        {errors.general && <div className="form-error">{errors.general}</div>}
        <button type="submit" className="btn btn-success btn-lg btn-block" disabled={loading}>
          {loading ? <Spinner size={20} /> : 'Sign up'}
        </button>
        <Link to="/login" className="link center-self">
          Already have an account?
        </Link>
      </form>
    </AuthShell>
  );
}
