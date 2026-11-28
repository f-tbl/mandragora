import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeNextPath } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Iniciar sesión" };

// Only this part reads searchParams, so the rest of the page prerenders.
async function LoginParams({
  searchParams,
}: Pick<PageProps<"/login">, "searchParams">) {
  const { error, next } = await searchParams;
  return (
    <>
      <input type="hidden" name="next" value={safeNextPath(next)} />
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
        >
          Usuario o contraseña incorrectos.
        </p>
      )}
    </>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col px-6 py-10">
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <Image src="/icon.svg" alt="" width={96} height={96} priority />
        <h1 className="text-3xl font-semibold tracking-tight">Mandrágora</h1>
        <p className="text-base text-foreground/80">
          Diagnóstico de cultivos a partir de fotos
        </p>
      </div>

      <form
        method="post"
        action="/api/auth/login"
        className="flex flex-col gap-5"
      >
        <Suspense>
          <LoginParams searchParams={searchParams} />
        </Suspense>

        <div className="flex flex-col gap-2">
          <Label htmlFor="username" className="text-base">
            Usuario
          </Label>
          <Input
            id="username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            required
            className="h-12 bg-white text-base"
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="password" className="text-base">
            Contraseña
          </Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="h-12 bg-white text-base"
          />
        </div>

        <Button type="submit" className="mt-2 h-12 w-full text-base">
          Ingresar
        </Button>
      </form>
    </main>
  );
}
