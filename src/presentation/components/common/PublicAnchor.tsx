import { Link, useNavigate } from "@tanstack/react-router";
import type { PublicAnchorProps } from "../../../interfaces/common/marketing.interface";
import { scrollPublicPage } from "../../../utils/publicScroll";

export function PublicAnchor({ hash, children, className, onNavigate }: PublicAnchorProps) {
  const navigate = useNavigate();
  return (
    <Link to="/" hash={hash} hashScrollIntoView={false} className={className} onClick={(event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = document.getElementById(hash);
      if (!target || window.location.pathname !== "/") return;
      event.preventDefault();
      onNavigate?.();
      navigate({ to: "/", hash, hashScrollIntoView: false, resetScroll: false }).then(() => {
        requestAnimationFrame(() => scrollPublicPage(target));
      });
    }}>{children}</Link>
  );
}
