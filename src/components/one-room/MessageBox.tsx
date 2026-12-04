"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { AtSign, FileText, Paperclip, Send, Video, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { newClientRequestId } from "@/lib/client-request-id";
import { chooseFiles, FILE_LIMIT, FILE_TYPES, roomRequest, splitMentions, subjectText, useRoomKey, type Draft, type NewMessage, type RoomDetails, type RoomMe, type RoomPerson } from "@/lib/one-room";
import { cn } from "@/lib/utils";

const GENERAL = "general";

export function MessageBox({ room, me, drafts, onSend }: { room: RoomDetails; me: RoomMe; drafts: Map<string, Draft>; onSend: (message: NewMessage) => void }) {
  const area = React.useRef<HTMLTextAreaElement>(null);
  const picker = React.useRef<HTMLInputElement>(null);
  const listId = React.useId();
  const [draft, setDraft] = React.useState<Draft>(drafts.get(room.id) || { body: "", files: [] });
  const { body, files } = draft;
  const [about, setAbout] = React.useState(GENERAL);
  /** The @name being typed, and where it starts. */
  const [typing, setTyping] = React.useState<{ name: string; start: number } | null>(null);
  const [active, setActive] = React.useState(0);

  const people = useQuery({ queryKey: useRoomKey("people"), queryFn: () => roomRequest<RoomPerson[]>("/people") }).data || [];
  const matches = typing ? people.filter((person) => person.id !== me.id && person.name.toLowerCase().includes(typing.name.toLowerCase())).slice(0, 8) : [];
  const subject = room.subjects.find((entry) => `${entry.type}:${entry.id}` === about);

  const change = (changes: Partial<Draft>) => {
    const next = { ...draft, ...changes };
    setDraft(next);
    drafts.set(room.id, next);
  };

  const attach = (chosen: File[]) => {
    const { files: added, problem } = chooseFiles(files, chosen);
    if (problem) toast.error(problem);
    change({ files: [...files, ...added.map((file) => ({ file, url: URL.createObjectURL(file), originalName: file.name, mimeType: file.type, size: file.size }))] });
  };

  const empty = !body.trim() && !files.length;
  const submit = () => {
    if (empty) return;
    const names = splitMentions(body, people.map((person) => person.name)).map((part) => part.name);
    const mentioned = people.filter((person) => names.includes(person.name));
    onSend({
      id: newClientRequestId(),
      author: me.id ? { id: me.id, name: people.find((person) => person.id === me.id)?.name || "" } : null,
      body: body.trim(),
      attachments: files,
      mentions: mentioned.map((person) => person.name),
      mentionIds: mentioned.map((person) => person.id),
      about: subject || null,
      at: new Date().toISOString(),
    });
    change({ body: "", files: [] });
  };

  const findMention = (text: string, caret: number) => {
    const name = /(?:^|\s)@([^\s@]*)$/.exec(text.slice(0, caret))?.[1];
    setTyping(name === undefined ? null : { name, start: caret - name.length - 1 });
    setActive(0);
  };
  const mention = (person: RoomPerson) => {
    if (!typing) return;
    const before = `${body.slice(0, typing.start)}@${person.name} `;
    change({ body: before + body.slice(typing.start + typing.name.length + 1) });
    setTyping(null);
    requestAnimationFrame(() => {
      area.current?.focus();
      area.current?.setSelectionRange(before.length, before.length);
    });
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (matches.length && ["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"].includes(event.key)) {
      event.preventDefault();
      if (event.key === "Escape") setTyping(null);
      else if (event.key === "ArrowDown") setActive((active + 1) % matches.length);
      else if (event.key === "ArrowUp") setActive((active + matches.length - 1) % matches.length);
      else mention(matches[active]);
    } else if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <form
      className="relative border-t border-border bg-slate-50 p-2 dark:bg-[#0a1410] sm:px-4 sm:py-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {matches.length > 0 && (
        <ul id={listId} role="listbox" aria-label="Mention someone" className="absolute bottom-full left-3 z-30 mb-1 max-h-64 w-72 max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-lg">
          {matches.map((person, index) => (
            <li
              key={person.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => {
                event.preventDefault();
                mention(person);
              }}
              className={cn("flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-sm hover:bg-muted md:min-h-9", index === active && "bg-muted")}
            >
              <AtSign className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{person.name}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="rounded-2xl border border-border bg-card shadow-sm transition focus-within:border-emerald-500/50 focus-within:ring-2 focus-within:ring-emerald-500/15">
        <Textarea
          ref={area}
          value={body}
          onChange={(event) => {
            change({ body: event.target.value });
            findMention(event.target.value, event.target.selectionStart);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setTyping(null)}
          maxLength={4000}
          rows={1}
          placeholder="Message your team. Use @ to mention."
          aria-label="Message your team"
          aria-autocomplete="list"
          aria-controls={matches.length ? listId : undefined}
          aria-activedescendant={matches.length ? `${listId}-${active}` : undefined}
          className="max-h-40 min-h-11 resize-none border-0 bg-transparent py-3 shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
        {files.length > 0 && (
          <div className="space-y-1 px-3 pb-2">
            <ul aria-label="Files to send" className="max-h-40 space-y-1 overflow-y-auto [scrollbar-width:thin]">
              {files.map((file) => (
                <li key={file.url} className="flex items-center gap-2 rounded-lg border border-border py-1 pl-1.5 text-xs">
                  {file.mimeType.startsWith("image/") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={file.url} alt="" className="size-9 shrink-0 rounded object-cover" />
                  ) : (
                    <span className="flex size-9 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
                      {file.mimeType.startsWith("video/") ? <Video className="size-4" aria-hidden /> : <FileText className="size-4" aria-hidden />}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{file.originalName}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    className="size-11 shrink-0 md:size-9"
                    aria-label={`Remove ${file.originalName}`}
                    onClick={() => {
                      URL.revokeObjectURL(file.url);
                      change({ files: files.filter((entry) => entry !== file) });
                    }}
                  >
                    <X aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">{FILE_LIMIT}</p>
          </div>
        )}
        <div className="flex items-center gap-2 border-t border-border p-1.5">
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            accept={FILE_TYPES.join(",")}
            onChange={(event) => {
              attach(Array.from(event.target.files || []));
              event.target.value = "";
            }}
          />
          {room.subjects.length > 0 && (
            <div className="flex min-w-0 items-center gap-2 pl-1.5 text-xs text-muted-foreground">
              <span id={`${listId}-about`} className="shrink-0">About</span>
              <Select value={subject ? about : GENERAL} onValueChange={setAbout}>
                <SelectTrigger aria-labelledby={`${listId}-about`} className="h-auto! min-h-11 min-w-0 whitespace-normal border-border py-1 text-left text-xs shadow-none *:data-[slot=select-value]:line-clamp-none md:min-h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-2rem)]">
                  <SelectItem value={GENERAL}>This customer</SelectItem>
                  {room.subjects.map((entry) => (
                    <SelectItem key={`${entry.type}:${entry.id}`} value={`${entry.type}:${entry.id}`}>
                      {subjectText(entry)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <Button type="button" variant="ghost" className="ml-auto size-11 shrink-0 text-muted-foreground md:size-9" onClick={() => picker.current?.click()} title={FILE_LIMIT} aria-label={`Add pictures, videos or files. ${FILE_LIMIT}.`}>
            <Paperclip aria-hidden />
          </Button>
          <Button type="submit" className="h-11 shrink-0 bg-gradient-to-r from-emerald-600 to-emerald-500 text-white! hover:brightness-110 disabled:opacity-60 md:h-9 dark:from-emerald-500 dark:to-cyan-600" disabled={empty}>
            <Send aria-hidden /> Send
          </Button>
        </div>
      </div>
    </form>
  );
}
