import type { FormEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useSignIn } from '../api/queries';
import screenshot from '../assets/report.jpg';
import { Logo } from '../components/Layout';
import { Alert, Button, buttonClass, Field } from '../components/ui';

export function Landing() {
  return (
    <div className="min-h-dvh bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Logo />
        <Link to="/login" className="link">Sign in</Link>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-10 pb-16 sm:px-6 sm:pt-16">
        <h1 className="max-w-3xl text-4xl leading-tight font-semibold sm:text-5xl">Does a quantum model help with your data?</h1>
        <p className="mt-5 max-w-2xl text-lg text-muted">
          Upload a table. QMLCare trains four classical and two quantum classifiers on the same rows, tests them in the same way, and
          writes a report you can check: scores, circuits, and what happens with less data or noisier hardware.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link to="/register" className={buttonClass()}>Create an account</Link>
          <Link to="/login" className={buttonClass('secondary')}>Sign in</Link>
        </div>
        <img src={screenshot} alt="Report that compares six models on a breast cancer dataset" width={2560} height={1500}
          className="mt-12 w-full rounded-lg border border-line" />
        <p className="mt-4 max-w-2xl text-sm text-muted">
          The quantum circuits run on a simulator, not on quantum hardware. QMLCare is for learning and research, not for medical decisions.
        </p>
      </main>
    </div>
  );
}

function AccountForm({ title, path, action, fields, footer }: {
  title: string; path: '/auth/login' | '/auth/register'; action: string; fields: ReactNode; footer: ReactNode;
}) {
  const signIn = useSignIn(path);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { email, password, fullName } = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    signIn.mutate({ email, password, fullName });
  };
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-10">
      <Link to="/" className="mb-8"><Logo /></Link>
      <h1 className="mb-6 text-3xl font-semibold">{title}</h1>
      <form onSubmit={submit} className="space-y-4">
        {fields}
        <Alert error={signIn.error} />
        <Button type="submit" busy={signIn.isPending} className="w-full">{action}</Button>
      </form>
      <p className="mt-6 text-sm text-muted">{footer}</p>
    </main>
  );
}

const email = <Field label="Email"><input name="email" type="email" className="input" autoComplete="email" required /></Field>;

export const Login = () => (
  <AccountForm title="Sign in" path="/auth/login" action="Sign in"
    fields={<>{email}<Field label="Password"><input name="password" type="password" className="input" autoComplete="current-password" required /></Field></>}
    footer={<>No account yet? <Link to="/register" className="link">Create one</Link></>} />
);

export const Register = () => (
  <AccountForm title="Create an account" path="/auth/register" action="Create account"
    fields={<>
      <Field label="Full name"><input name="fullName" className="input" autoComplete="name" maxLength={100} required /></Field>
      {email}
      <Field label="Password" hint="At least 8 characters.">
        <input name="password" type="password" className="input" autoComplete="new-password" minLength={8} required />
      </Field>
    </>}
    footer={<>Already have an account? <Link to="/login" className="link">Sign in</Link></>} />
);
