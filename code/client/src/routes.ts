import { type RouteConfig } from "@react-router/dev/routes";
import { flatRoutes } from "@react-router/fs-routes";

// File based routing: every file under src/routes becomes a route.
export default flatRoutes() satisfies RouteConfig;
