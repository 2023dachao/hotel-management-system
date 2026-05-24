"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Hotel, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDefaultPathForPermissions } from "@/lib/navigation";
import { loginSchema } from "@/lib/validations/auth";

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginForm() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState("");

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      loginName: "",
      password: "",
      rememberMe: true
    }
  });

  const isSubmitting = form.formState.isSubmitting;

  async function onSubmit(values: LoginFormValues) {
    setErrorMessage("");

    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(values)
    });

    const responseText = await response.text();
    const result = parseLoginResponse(responseText);

    if (!response.ok || !result.success) {
      setErrorMessage(result.error?.message ?? "登录失败，请稍后重试");
      return;
    }

    const permissions = result.data?.user?.permissions ?? [];
    router.replace(getDefaultPathForPermissions(permissions));
    router.refresh();
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="grid min-h-screen lg:grid-cols-[1fr_480px]">
        <section className="hidden bg-slate-950 px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-white text-slate-950">
              <Hotel className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm text-slate-300">Single Hotel PMS</p>
              <h1 className="text-xl font-semibold tracking-normal">酒店管理系统</h1>
            </div>
          </div>
          <div className="max-w-xl">
            <p className="text-3xl font-semibold leading-tight tracking-normal">
              前台、房态和收银的一体化工作台
            </p>
            <p className="mt-4 text-sm leading-6 text-slate-300">
              第一版从登录、工作台和房间管理开始，逐步接入预订、入住、退房和账务。
            </p>
          </div>
        </section>

        <section className="flex items-center justify-center px-6 py-10">
          <Card className="w-full max-w-[420px] rounded-lg shadow-sm">
            <CardHeader className="space-y-2">
              <div className="flex h-11 w-11 items-center justify-center rounded-md bg-primary text-primary-foreground lg:hidden">
                <Hotel className="h-5 w-5" aria-hidden="true" />
              </div>
              <CardTitle className="text-2xl">登录系统</CardTitle>
              <CardDescription>使用员工账号进入酒店后台</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-5" onSubmit={form.handleSubmit(onSubmit)}>
                <div className="space-y-2">
                  <Label htmlFor="loginName">账号</Label>
                  <Input
                    id="loginName"
                    autoComplete="username"
                    placeholder="admin"
                    {...form.register("loginName")}
                  />
                  {form.formState.errors.loginName ? (
                    <p className="text-sm text-destructive">
                      {form.formState.errors.loginName.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password">密码</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="请输入密码"
                    {...form.register("password")}
                  />
                  {form.formState.errors.password ? (
                    <p className="text-sm text-destructive">
                      {form.formState.errors.password.message}
                    </p>
                  ) : null}
                </div>

                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-input"
                    {...form.register("rememberMe")}
                  />
                  保持登录状态
                </label>

                {errorMessage ? (
                  <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {errorMessage}
                  </div>
                ) : null}

                <Button className="w-full" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  登录
                </Button>
              </form>
            </CardContent>
          </Card>
        </section>
      </div>
    </main>
  );
}

function parseLoginResponse(responseText: string) {
  if (!responseText) {
    return {
      success: false,
      error: {
        message: "服务端没有返回有效响应"
      }
    };
  }

  try {
    return JSON.parse(responseText);
  } catch {
    return {
      success: false,
      error: {
        message: "服务端返回格式异常"
      }
    };
  }
}
