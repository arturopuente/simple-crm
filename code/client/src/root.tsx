import { useState } from "react";
import { Links, Meta, NavLink, Outlet, Scripts, ScrollRestoration } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Route } from "./+types/root";
import stylesheet from "./index.css?url";

export const links: Route.LinksFunction = () => [{ rel: "stylesheet", href: stylesheet }];

export const meta: Route.MetaFunction = () => [{ title: "SimpleCrm" }];

const navClass = "px-4 py-2 rounded font-medium transition";
const activeNavClass = "bg-blue-500 text-white";
const inactiveNavClass = "bg-gray-200 text-gray-700 hover:bg-gray-300";

const navLinkClass = ({ isActive }: { isActive: boolean }) => `${navClass} ${isActive ? activeNavClass : inactiveNavClass}`;

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <html lang="en">
        <head>
            <meta charSet="UTF-8" />
            <meta name="viewport" content="width=device-width, initial-scale=1.0" />
            <Meta />
            <Links />
        </head>
        <body>
            {children}
            <ScrollRestoration />
            <Scripts />
        </body>
    </html>
);

export default function Root() {
    // Created in state so the client isn't shared across requests or rebuilt on render.
    const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } }));

    return (
        <QueryClientProvider client={queryClient}>
            <div className="p-4 space-y-8">
                <div className="flex justify-between items-center">
                    <h1 className="text-xl font-bold">SimpleCRM</h1>
                    <nav className="flex gap-2">
                        <NavLink to="/" end className={navLinkClass}>
                            Home
                        </NavLink>
                        <NavLink to="/pipeline" className={navLinkClass}>
                            Pipeline
                        </NavLink>
                        <NavLink to="/reports" className={navLinkClass}>
                            Reports
                        </NavLink>
                        <NavLink to="/settings" className={navLinkClass}>
                            Settings
                        </NavLink>
                    </nav>
                </div>

                <Outlet />
            </div>
        </QueryClientProvider>
    );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
    const message = error instanceof Error ? error.message : "Something went wrong";
    return (
        <div className="p-4">
            <h1 className="text-xl font-bold">Oops</h1>
            <p className="text-red-500">{message}</p>
        </div>
    );
}
