"use client";

import * as React from "react";
import * as AvatarPrimitive from "@radix-ui/react-avatar";

import { cn, resolveImageUrl } from "@/lib/utils";
import { hasFailedAvatar, rememberFailedAvatar } from "@/lib/avatar-failure";

function Avatar({
  className,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Root>) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      className={cn(
        "relative flex size-8 shrink-0 overflow-hidden rounded-full",
        className,
      )}
      {...props}
    />
  );
}

function AvatarImage({
  className,
  src,
  onLoadingStatusChange,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Image>) {
  const normalizedSrc = typeof src === "string" ? resolveImageUrl(src) : src;
  const srcKey = typeof normalizedSrc === "string" ? normalizedSrc : "";
  const [failed, setFailed] = React.useState(() => hasFailedAvatar(srcKey));

  React.useEffect(() => {
    setFailed(hasFailedAvatar(srcKey));
  }, [srcKey]);

  if (!normalizedSrc || failed) {
    return null;
  }

  return (
    <AvatarPrimitive.Image
      data-slot="avatar-image"
      className={cn("aspect-square size-full object-cover object-center", className)}
      src={normalizedSrc}
      onLoadingStatusChange={(status) => {
        if (status === "error" && srcKey) {
          rememberFailedAvatar(srcKey);
          setFailed(true);
        }
        onLoadingStatusChange?.(status);
      }}
      {...props}
    />
  );
}

function AvatarFallback({
  className,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Fallback>) {
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn(
        "bg-muted flex size-full items-center justify-center rounded-full",
        className,
      )}
      {...props}
    />
  );
}

export { Avatar, AvatarImage, AvatarFallback };
