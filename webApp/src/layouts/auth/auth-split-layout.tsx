import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AppLogo from '@/components/app-logo';
import { t } from '@/i18n';

const bars = [38, 52, 44, 63, 58, 76, 71, 88];

/** Brand panel (decorative, no real data): flat graphite with a frosted preview card. */
function Preview() {
    return (
        <div aria-hidden className="relative hidden overflow-hidden rounded-2xl bg-[#0b0b0c] text-white lg:flex lg:flex-col lg:justify-between">
            <div className="p-10">
                <p className="text-xs font-semibold tracking-[0.2em] text-[#c0804f]">{t('authTagline')}</p>
                <h2 className="mt-4 max-w-md text-3xl leading-tight font-semibold">{t('authHeadline')}</h2>
            </div>
            <div className="m-8 rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-md">
                <div className="mb-4 text-sm font-medium">{t('authPreviewTitle')}</div>
                <div className="grid grid-cols-3 gap-3 text-xs">
                    {[[t('authPreviewKpi1'), '1.284'], [t('authPreviewKpi2'), '4'], [t('authPreviewKpi3'), '12']].map(([k, v]) => (
                        <div key={k} className="rounded-lg bg-white/10 p-3">
                            <p className="text-white/70">{k}</p>
                            <p className="mt-1 text-xl font-semibold">{v}</p>
                        </div>
                    ))}
                </div>
                <div className="mt-4 flex h-20 items-end gap-2">
                    {bars.map((h, i) => (
                        <div key={i} className="flex-1 rounded-sm bg-[#c0804f]" style={{ height: `${h}%`, opacity: 0.45 + i * 0.07 }} />
                    ))}
                </div>
                <ul className="mt-4 grid gap-2 text-xs text-white/75">
                    {[t('authPoint1'), t('authPoint2'), t('authPoint3')].map((p) => (
                        <li key={p} className="flex items-center gap-2">
                            <span className="size-1.5 rounded-full bg-[#c0804f]" />
                            {p}
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}

/** Login / Sign up tabs. Both are routes of this app. */
function Tabs({ active }: { active: 'login' | 'register' }) {
    const base = 'flex-1 rounded-full px-4 py-2 text-center text-sm font-medium transition-colors';
    const on = `${base} bg-background text-foreground shadow-sm`;
    const off = `${base} text-muted-foreground hover:text-foreground`;
    return (
        <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1" role="tablist">
            <Link to="/login" role="tab" aria-selected={active === 'login'} className={active === 'login' ? on : off}>
                {t('tabLogin')}
            </Link>
            <Link to="/register" role="tab" aria-selected={active === 'register'} className={active === 'register' ? on : off}>
                {t('tabSignUp')}
            </Link>
        </div>
    );
}

/** Split auth layout, full width: form on the left, product preview on the right. */
export default function AuthSplitLayout({
                                            title,
                                            description,
                                            tab,
                                            children,
                                        }: {
    title: string;
    description: string;
    tab?: 'login' | 'register';
    children: ReactNode;
}) {
    return (
        <div className="min-h-dvh bg-muted text-foreground">
            <div className="grid min-h-dvh w-full overflow-hidden bg-background p-3 lg:grid-cols-2 lg:gap-3">
                <main className="flex flex-col px-4 py-4 sm:px-12">
                    <header className="flex h-16 items-center">
                        <Link to="/" className="flex items-center">
                            <AppLogo />
                        </Link>
                    </header>

                    <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 py-8">
                        {tab && <Tabs active={tab} />}
                        <div className="space-y-2 text-center">
                            <h1 className="text-3xl leading-tight font-semibold tracking-tight">{title}</h1>
                            <p className="text-balance text-sm text-muted-foreground">{description}</p>
                        </div>
                        <div className="grid w-full gap-4 text-left">{children}</div>
                    </div>

                    <p className="text-center text-xs text-muted-foreground">© {new Date().getFullYear()} STUVVION</p>
                </main>
                <Preview />
            </div>
        </div>
    );
}