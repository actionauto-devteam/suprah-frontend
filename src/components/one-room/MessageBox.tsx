"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AtSign, Loader2, SendHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { roomRequest, splitMentions, subjectText, useRoomKey, type RoomDetails, type RoomMe, type RoomPerson } from "@/lib/one-room";
import { userErrorMessage } from "@/lib/user-error";
import { cn } from "@/lib/utils";

const GENERAL = "general";

export function MessageBox({ room, me, drafts, onSent }: { room: RoomDetails; me: RoomMe; drafts: Map<string, string>; onSent: () => void }) {
  const queryClient = useQueryClient();
  const area = React.useRef<HTMLTextAreaElement>(null);
  const listId = React.useId();
  const [body, setBody] = React.useState(drafts.get(room.id) || "");
  const [about, setAbout] = React.useState(GENERAL);
  /** The @name being typed, and where it starts. */
  const [typing, setTyping] = React.useState<{ name: string; start: number } | null>(null);
  const [active, setActive] = React.useState(0);

  const people = useQuery({ queryKey: useRoomKey("people"), queryFn: () => roomRequest<RoomPerson[]>("/people") }).data || [];
  const matches = typing ? people.filter((person) => person.id !== me.id && person.name.toLowerCase().includes(typing.name.toLowerCase())).slice(0, 8) : [];
  const subject = room.subjects.find((entry) => `${entry.type}:${entry.id}` === about);

  const write = (text: string) => {
    setBody(text);
    drafts.set(room.id, text);
  };

  const send = useMutation({
    mutationFn: () => {
      const names = splitMentions(body, people.map((person) => person.name)).map((part) => part.name);
      const mentions = people.filter((person) => names.includes(person.name)).map((person) => person.id);
      return roomRequest(`/threads/${room.id}/messages`, "post", { body, mentions, about: subject && { type: subject.type, id: subject.id } });
    },
    onSuccess: async () => {
      write("");
      await queryClient.invalidateQueries({ queryKey: ["one-room"] });
      onSent();
    },
    onError: (error) => toast.error(userErrorMessage(error, "send your message")),
  });
  const submit = () => {
    if (body.trim() && !send.isPending) send.mutate();
  };

  const findMention = (text: string, caret: number) => {
    const name = /(?:^|\s)@([^\s@]*)$/.exec(text.slice(0, caret))?.[1];
    setTyping(name === undefined ? null : { name, start: caret - name.length - 1 });
    setActive(0);
  };
  const mention = (person: RoomPerson) => {
    if (!typing) return;
    const before = `${body.slice(0, typing.start)}@${person.name} `;
    write(before + body.slice(typing.start + typing.name.length + 1));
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
      className="relative space-y-2 border-t border-border bg-card p-3"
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
      {room.subjects.length > 0 && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span id={`${listId}-about`} className="shrink-0">About</span>
          <Select value={subject ? about : GENERAL} onValueChange={setAbout}>
            <SelectTrigger aria-labelledby={`${listId}-about`} className="h-auto! min-h-11 min-w-0 whitespace-normal py-1 text-left text-xs *:data-[slot=select-value]:line-clamp-none md:min-h-8">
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
      <div className="flex items-end gap-2">
        <Textarea
          ref={area}
          value={body}
          onChange={(event) => {
            write(event.target.value);
            findMention(event.target.value, event.target.selectionStart);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setTyping(null)}
          readOnly={send.isPending}
          maxLength={4000}
          rows={1}
          placeholder="Message your team. Type @ to mention someone."
          aria-label="Message your team"
          aria-autocomplete="list"
          aria-controls={matches.length ? listId : undefined}
          aria-activedescendant={matches.length ? `${listId}-${active}` : undefined}
          className="max-h-40 min-h-11 min-w-0 flex-1 resize-none py-2.5"
        />
        <Button type="submit" className="size-11 shrink-0" disabled={!body.trim() || send.isPending} aria-label="Send to your team">
          {send.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <SendHorizontal aria-hidden />}
        </Button>
      </div>
    </form>
  );
}
