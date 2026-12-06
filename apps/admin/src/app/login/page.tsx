import { APP_NAME } from '@facilito/shared';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

import { LoginForm } from './login-form';

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">{APP_NAME} · Administración</CardTitle>
          <p className="text-sm text-muted-foreground">Ingresa con tu cuenta de administrador.</p>
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
      </Card>
    </main>
  );
}
