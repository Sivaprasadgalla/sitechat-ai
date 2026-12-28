"use client";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/** A question in the middle of the screen. `children` holds the button that goes ahead. */
export function Confirm({ trigger, title, note, cancel, children, open, onOpenChange }: { trigger: React.ReactNode; title: string; note: string; cancel: string; children: React.ReactNode; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="gap-5 rounded-3xl p-7">
        <DialogHeader className="pr-10 text-left"><DialogTitle className="text-2xl font-bold">{title}</DialogTitle><DialogDescription className="text-base">{note}</DialogDescription></DialogHeader>
        <div className="flex flex-wrap items-end gap-3">{children}<DialogClose className="btn btn-plain">{cancel}</DialogClose></div>
      </DialogContent>
    </Dialog>
  );
}
