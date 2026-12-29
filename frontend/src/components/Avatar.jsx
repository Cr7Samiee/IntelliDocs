
import { useEffect, useState } from "react";
import { useWorkspace } from "../context/useWorkspace";

function getInitials(name) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) return "ID";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();

  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function Avatar({
  className = "h-8 w-8",
  initialsClassName = "text-label-md",
}) {
  const { user } = useWorkspace();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [user.avatar]);

  if (failed || !user.avatar) {
    return (
      <span
        className={`${className} inline-flex shrink-0 items-center justify-center rounded-full border border-light-outline-variant/60 bg-light-primary font-label text-light-on-primary ${initialsClassName}`}
        aria-hidden="true"
      >
        {getInitials(user.name)}
      </span>
    );
  }

  return (
    <img
      src={user.avatar}
      alt={user.name || "User avatar"}
      onError={() => setFailed(true)}
      className={`${className} shrink-0 rounded-full border border-light-outline-variant/60 object-cover`}
    />
  );
}
