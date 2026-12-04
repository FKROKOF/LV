import { withAuth } from "next-auth/middleware";

export default withAuth({
  pages: { signIn: "/login" },
});

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/trips/:path*",
    "/companions/:path*",
    "/footprints/:path*",
    "/preferences/:path*",
  ],
};
