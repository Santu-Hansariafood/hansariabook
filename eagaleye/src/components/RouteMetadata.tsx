import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const siteOrigin = "https://hansariabook.in";
const homeTitle =
  "Hansaria Book | Employee Attendance & Workforce Management";
const homeDescription =
  "Manage employee attendance, shifts, leave, overtime, and payroll workflows with Hansaria Book, a workforce management platform.";

const policyTitles: Record<string, string> = {
  "/privacy-policy": "Privacy Policy",
  "/terms-and-conditions": "Terms and Conditions",
  "/data-deletion-policy": "Data Deletion Policy",
  "/employee-exit-policy": "Employee Exit Policy",
};

const setMetaContent = (selector: string, content: string) => {
  const element = document.head.querySelector<HTMLMetaElement>(selector);
  element?.setAttribute("content", content);
};

const RouteMetadata = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const isHome = pathname === "/";
    const title = isHome
      ? homeTitle
      : pathname === "/login"
        ? "Sign in | Hansaria Book"
        : policyTitles[pathname]
          ? `${policyTitles[pathname]} | Hansaria Book`
          : "Private workspace | Hansaria Book";
    const description = isHome
      ? homeDescription
      : pathname === "/login"
        ? "Sign in to access your Hansaria Book employee attendance and workforce management workspace."
        : "This Hansaria Book page is part of the private workforce management application.";
    const robots = isHome
      ? "index, follow, max-image-preview:large"
      : "noindex, nofollow";
    const canonicalUrl = new URL(pathname, siteOrigin).toString();

    document.title = title;
    setMetaContent('meta[name="description"]', description);
    setMetaContent('meta[name="robots"]', robots);
    setMetaContent('meta[property="og:title"]', title);
    setMetaContent('meta[property="og:description"]', description);
    setMetaContent('meta[property="og:url"]', canonicalUrl);
    setMetaContent('meta[name="twitter:title"]', title);
    setMetaContent('meta[name="twitter:description"]', description);

    const canonical = document.head.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]',
    );
    canonical?.setAttribute("href", canonicalUrl);
  }, [pathname]);

  return null;
};

export default RouteMetadata;
