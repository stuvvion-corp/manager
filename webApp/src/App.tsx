import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { Ambient } from '@/components/ambient';
import { Toaster } from '@/components/ui/sonner';
import { useAppearance } from '@/hooks/use-appearance';
import { startIdleWatch } from '@/lib/idle';
import { startSession } from '@/lib/session';
import { router } from '@/routes';

export function App() {
    useAppearance();
    useEffect(() => { startSession(); return startIdleWatch(); }, []);
    return (
        <>
            <Ambient />
            <RouterProvider router={router} future={{ v7_startTransition: true }} />
            <Toaster />
        </>
    );
}