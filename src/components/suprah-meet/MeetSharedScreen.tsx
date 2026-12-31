"use client";

import * as React from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import styles from "./MeetSharedScreen.module.css";

interface MeetSharedScreenProps {
  tileId: number;
  bind: (tileId: number, element: HTMLVideoElement | null) => void;
  children: React.ReactNode;
  /** Hide the side filmstrip when a purpose layout places people itself. */
  filmstrip?: boolean;
  /** Keep the expand dialog inside the fullscreen meeting shell. */
  portalContainer?: HTMLElement | null;
}

export function MeetSharedScreen({ tileId, bind, children, filmstrip = true, portalContainer }: MeetSharedScreenProps) {
  const [expanded, setExpanded] = React.useState(false);
  // The video on screen now. Expand moves the picture into the expanded view,
  // whose video only appears a moment after `expanded` changes (the dialog adds
  // its contents one step later). Binding used to run in that gap, found no
  // video and was never retried, so the expanded view showed only its
  // background. Following the element itself binds whichever video is there.
  const [videoEl, setVideoEl] = React.useState<HTMLVideoElement | null>(null);
  // Bind after layout. A ref cleanup that clears srcObject detaches the Chime
  // stream on ordinary re-renders, which is why a share can be invisible even
  // though the tile exists. Re-bind once the element has a real size.
  React.useEffect(() => {
    const element = videoEl;
    if (!element) return;
    const attach = () => bind(tileId, element);
    attach();
    let sized = element.clientWidth > 0 && element.clientHeight > 0;
    const observer = new ResizeObserver(() => {
      const nowSized = element.clientWidth > 0 && element.clientHeight > 0;
      if (nowSized && !sized) {
        sized = true;
        attach();
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [bind, tileId, videoEl]);
  const video = (
    <video ref={setVideoEl} autoPlay playsInline muted aria-label="Shared screen"
      className={styles.video} />
  );

  return (
    <div className={filmstrip ? styles.stage : `${styles.stage} ${styles.stageOnly}`}>
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <div className={styles.viewer}>
          {!expanded && video}
          <DialogTrigger asChild>
            <button type="button" className={styles.expand} aria-label="Expand shared screen">
              <Maximize2 className="size-4" aria-hidden /> Expand
            </button>
          </DialogTrigger>
        </div>
        <DialogContent className={styles.expanded} overlayClassName="z-[100]" showCloseButton={false} container={portalContainer}>
          <DialogTitle className="sr-only">Shared screen</DialogTitle>
          <div className={styles.fullVideo}>{expanded && video}</div>
          <div className={styles.controls}>
            <DialogDescription className={styles.hint}>Rotate your phone for a larger view.</DialogDescription>
            <DialogClose asChild>
              <button type="button" className={styles.close}>
                <Minimize2 className="size-4" aria-hidden /> Back to meeting
              </button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
      <div className={styles.people}>{children}</div>
    </div>
  );
}
