type ModulePageProps = {
  title: string;
  description: string;
  currentScope: string[];
};

export function ModulePage({ title, description, currentScope }: ModulePageProps) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-primary">后台模块</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-normal text-slate-950">
          {title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{description}</p>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold tracking-normal text-slate-950">
          当前阶段范围
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {currentScope.map((item) => (
            <div key={item} className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-sm font-medium text-slate-700">{item}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
