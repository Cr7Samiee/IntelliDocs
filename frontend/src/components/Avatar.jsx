import { useState } from "react";
import { USER } from "../data/user";

export default function Avatar({ className = "h-8 w-8", initialsClassName = "text-label-md" }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        className={`${className} inline-flex shrink-0 items-center justify-center rounded-full border border-light-outline-variant/60 bg-light-primary font-label text-light-on-primary ${initialsClassName}`}
        aria-hidden="true"
      >
        EV
      </span>
    );
  }

  return (
    <img
      src={USER.avatar}
      alt={USER.name}
      onError={() => setFailed(true)}
      className={`${className} shrink-0 rounded-full border border-light-outline-variant/60 object-cover`}
    />
  );
}
