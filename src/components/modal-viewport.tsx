"use client";

import { useEffect, useState, type ComponentPropsWithoutRef } from "react";
import { createPortal } from "react-dom";

export function ModalViewport({ className, ...props }: ComponentPropsWithoutRef<"div">) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);

  return host ? createPortal(<div {...props} className={`modal-viewport ${className ?? ""}`} />, host) : null;
}
