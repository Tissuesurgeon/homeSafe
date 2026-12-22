import { Notice, useTitle } from "./shared";

export function NotFound() {
  useTitle("Page not found | HomeSafe");
  return (
    <Notice title="There's no page here.">
      <p>Check the link, or <a href="/">go to the HomeSafe home page</a>.</p>
    </Notice>
  );
}
