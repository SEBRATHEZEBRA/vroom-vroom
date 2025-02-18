import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  images: {
    remotePatterns: [
      // Strava profile pictures
      {
        protocol: "https",
        hostname: "dgalywyr863hv.cloudfront.net",
        pathname: "/pictures/athletes/**"
      }
    ],
  },
};

export default nextConfig;
