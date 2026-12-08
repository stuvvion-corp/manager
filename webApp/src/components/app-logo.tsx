/** `LOGO` is a reserved slot until the official logotype file is delivered (design system §1). */
export default function AppLogo({ compact = false }: { compact?: boolean }) {
    return (
        <>
            <div className="flex aspect-square size-9 items-center justify-center rounded-lg border border-dashed border-sidebar-primary/60 text-[9px] font-bold tracking-widest text-sidebar-primary">LOGO</div>
            {!compact && (
                <div className="ml-1 grid flex-1 text-left leading-tight">
                    <span className="truncate font-[family-name:var(--font-heading)] text-sm font-semibold tracking-tight">STUVVION</span>
                    <span className="truncate text-xs text-muted-foreground">Manager</span>
                </div>
            )}
        </>
    );
}
