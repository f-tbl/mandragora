import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeNextPath } from "@/lib/auth/session";
import { SubmitButton } from "./_components/submit-button";
import { login } from "./actions";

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
    <main className="grid flex-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <section
        aria-hidden
        className="relative hidden flex-col justify-between overflow-hidden bg-ink p-12 text-ink-foreground lg:flex"
      >
        <p className="eyebrow text-ink-muted">Soja · Maíz · Trigo · Vid</p>
        <span className="mandrake absolute top-1/2 left-1/2 h-[78%] w-[52%] -translate-x-1/2 -translate-y-1/2 text-ink-foreground opacity-90" />
        <p className="relative max-w-sm font-mono text-sm leading-relaxed text-ink-muted">
          IA para la sanidad de tus cultivos. Diagnóstico de enfermedades,
          plagas y carencias a partir de fotos.
        </p>
      </section>

      <div className="mx-auto flex w-full max-w-sm flex-col justify-center gap-10 px-6 py-10">
        <div className="flex flex-col items-center gap-3 text-center lg:items-start lg:text-left">
          <Image
            src="/icon.svg"
            alt=""
            width={96}
            height={96}
            priority
            className="lg:hidden"
          />
          <p className="eyebrow hidden lg:block">Bienvenido</p>
          <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
            Mandrágora
          </h1>
          <p className="font-mono text-sm text-muted-foreground">
            Diagnóstico de cultivos a partir de fotos
          </p>
        </div>

        <form action={login} className="flex flex-col gap-5">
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
              className="h-12 bg-card text-base"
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
              className="h-12 bg-card text-base"
            />
          </div>

          <SubmitButton />
        </form>
      </div>
    </main>
  );
}
