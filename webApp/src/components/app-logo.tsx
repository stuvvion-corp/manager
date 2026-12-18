/** Files are named after StuvvionBrandAssets (sharedLogic); `_dark` is the inverted variant. */
export default function AppLogo() {
    return (
        <>
            <img src="/brand/stuvvion_logo.svg" alt="Stuvvion" className="h-7 w-auto max-w-full shrink-0 object-contain object-left dark:hidden" />
            <img src="/brand/stuvvion_logo_dark.svg" alt="Stuvvion" className="hidden h-7 w-auto max-w-full shrink-0 object-contain object-left dark:block" />
            {/*{!compact && (*/}
            {/*    <div className="ml-1 grid flex-1 text-left leading-tight">*/}
            {/*        <span className="truncate text-xs text-muted-foreground">Manager</span>*/}
            {/*    </div>*/}
            {/*)}*/}
        </>
    );
}
