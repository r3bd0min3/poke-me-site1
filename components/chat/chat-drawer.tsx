'use client'

import { ArrowLeft, Ban, ShieldAlert, Smile } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useUI } from '@/components/app-providers'
import { useChats, useMe, useMessages } from '@/hooks/use-data'
import { revalidateAll, sendJSON } from '@/lib/api'

const CHAT_EMOJIS = ['😀', '😂', '🥰', '😍', '😎', '😭', '🥺', '😊', '✨', '❤️', '💕', '💖', '🎉', '👍', '👎', '👏', '🙏', '👋', '🔥', '🌈', '🫶', '💀', '🤔', '🙌', '💃', '🦋', '🐸', '😺', '😴', '☕', '🎶', '💌']

function formatMessageDateTime(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp)
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  activeThread: string | null
  onActiveThreadChange: (id: string | null) => void
}

export function ChatDrawer({ open, onOpenChange, activeThread, onActiveThreadChange }: Props) {
  const { me } = useMe()
  const { playMessageSound } = useUI()
  const { chats, loaded: chatsLoaded } = useChats(me?.id ?? null)
  const active = chats.find((c) => c.id === activeThread) ?? null
  const previousMessageIds = useRef<{ userId: string; ids: Set<string> } | null>(null)

  // Thread disappeared (blocked or account switched): fall back to the list.
  useEffect(() => {
    if (activeThread && me && chats.length >= 0 && !chats.some((c) => c.id === activeThread)) {
      const t = setTimeout(() => onActiveThreadChange(null), 600)
      return () => clearTimeout(t)
    }
  }, [activeThread, chats, me, onActiveThreadChange])

  useEffect(() => {
    if (!me || !chatsLoaded) {
      previousMessageIds.current = null
      return
    }

    const currentIds = new Set(chats.flatMap((chat) => (chat.lastMessageId ? [chat.lastMessageId] : [])))
    const previous = previousMessageIds.current
    if (previous?.userId === me.id) {
      const newIncoming = chats.filter(
        (chat) =>
          !(open && chat.id === activeThread) &&
          chat.lastMessageId &&
          chat.lastMessageSenderId &&
          chat.lastMessageSenderId !== me.id &&
          !previous.ids.has(chat.lastMessageId),
      )
      for (const chat of newIncoming) {
        if (!chat.lastMessageId) continue
        playMessageSound(chat.lastMessageId)
        toast.message(`New message from ${chat.other.displayName}`, {
          action: {
            label: 'Open chat',
            onClick: () => {
              onActiveThreadChange(chat.id)
              onOpenChange(true)
            },
          },
        })
      }
    }
    previousMessageIds.current = { userId: me.id, ids: currentIds }
  }, [activeThread, chats, chatsLoaded, me, onActiveThreadChange, onOpenChange, open, playMessageSound])

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 border-l-2 border-border p-0 sm:max-w-md">
        <SheetHeader className="border-b-2 border-border">
          <SheetTitle className="flex items-center gap-2 font-display text-xl font-normal">
            {active && (
              <Button variant="ghost" size="icon-sm" onClick={() => onActiveThreadChange(null)} aria-label="Back to chats">
                <ArrowLeft />
              </Button>
            )}
            {active ? active.other.displayName : 'Chats'}
          </SheetTitle>
          <SheetDescription className="flex items-center gap-1.5 text-xs">
            <ShieldAlert className="size-3.5" aria-hidden />
            Text only · not moderated · block anytime
          </SheetDescription>
        </SheetHeader>
        {!me ? (
          <p className="p-6 text-sm text-muted-foreground">Log in to see your chats.</p>
        ) : active ? (
          <ChatThread
            key={active.id}
            threadId={active.id}
            meId={me.id}
            otherId={active.other.id}
            otherName={active.other.displayName}
            onBlocked={() => onActiveThreadChange(null)}
          />
        ) : chats.length === 0 ? (
          <p className="p-6 text-sm leading-relaxed text-muted-foreground">
            No chats yet. Chat unlocks when you and someone poke each other.
          </p>
        ) : (
          <ul className="flex-1 overflow-y-auto">
            {chats.map((chat) => (
              <li key={chat.id}>
                <button
                  type="button"
                  onClick={() => onActiveThreadChange(chat.id)}
                  className="flex w-full items-center gap-3 border-b border-border/20 px-4 py-3 text-left hover:bg-muted"
                >
                  <img src={chat.other.avatar || '/placeholder.svg'} alt="" className="size-10 rounded-full border-2 border-border object-cover" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-semibold">{chat.other.displayName}</span>
                    <span className="truncate text-sm text-muted-foreground">{chat.lastMessage ?? 'Say hi!'}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </SheetContent>
    </Sheet>
  )
}

function ChatThread({
  threadId,
  meId,
  otherId,
  otherName,
  onBlocked,
}: {
  threadId: string
  meId: string
  otherId: string
  otherName: string
  onBlocked: () => void
}) {
  const router = useRouter()
  const { playMessageSound } = useUI()
  const { data, mutate } = useMessages(threadId)
  const [text, setText] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [confirmBlock, setConfirmBlock] = useState(false)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const messages = data?.messages ?? []
  const previousMessages = useRef<{ threadId: string; ids: Set<string> } | null>(null)
  const typingActive = useRef(false)
  const typingStopTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const typingHeartbeatTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function publishTyping(typing: boolean) {
    void sendJSON(`/api/chats/${threadId}/typing`, { typing }).catch((error) => {
      setNotice(error instanceof Error ? error.message : 'Could not update typing status.')
    })
  }

  function updateTypingStatus(value: string) {
    if (typingStopTimer.current) clearTimeout(typingStopTimer.current)
    typingStopTimer.current = null
    if (!value.trim()) {
      if (typingHeartbeatTimer.current) clearTimeout(typingHeartbeatTimer.current)
      typingHeartbeatTimer.current = null
      if (typingActive.current) {
        typingActive.current = false
        publishTyping(false)
      }
      return
    }

    if (!typingActive.current) {
      typingActive.current = true
      publishTyping(true)
    }
    if (!typingHeartbeatTimer.current) {
      const heartbeat = () => {
        if (!typingActive.current) return
        publishTyping(true)
        typingHeartbeatTimer.current = setTimeout(heartbeat, 2000)
      }
      typingHeartbeatTimer.current = setTimeout(heartbeat, 2000)
    }
    typingStopTimer.current = setTimeout(() => {
      typingActive.current = false
      if (typingHeartbeatTimer.current) clearTimeout(typingHeartbeatTimer.current)
      typingHeartbeatTimer.current = null
      typingStopTimer.current = null
      publishTyping(false)
    }, 2500)
  }

  useEffect(() => {
    return () => {
      if (typingStopTimer.current) clearTimeout(typingStopTimer.current)
      if (typingHeartbeatTimer.current) clearTimeout(typingHeartbeatTimer.current)
      typingStopTimer.current = null
      typingHeartbeatTimer.current = null
      typingActive.current = false
    }
  }, [threadId])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length])

  useEffect(() => {
    if (!data) return
    const currentIds = new Set(data.messages.map((message) => message.id))
    const previous = previousMessages.current
    if (previous?.threadId === threadId) {
      const incoming = data.messages.find((message) => message.senderId !== meId && !previous.ids.has(message.id))
      if (incoming) playMessageSound(incoming.id)
    }
    previousMessages.current = { threadId, ids: currentIds }
  }, [data, meId, playMessageSound, threadId])

  async function send() {
    const value = text.trim()
    if (!value) return
    updateTypingStatus('')
    setText('')
    setNotice(null)
    try {
      await sendJSON(`/api/chats/${threadId}`, { text: value })
      mutate()
    } catch (err) {
      setText(value)
      updateTypingStatus(value)
      setNotice(err instanceof Error ? err.message : 'Could not send')
    }
  }

  function insertEmoji(emoji: string) {
    const textarea = textareaRef.current
    const start = textarea?.selectionStart ?? text.length
    const end = textarea?.selectionEnd ?? text.length
    const nextText = `${text.slice(0, start)}${emoji}${text.slice(end)}`
    if (nextText.length > 1000) {
      setNotice('Messages are limited to 1000 characters.')
      return
    }

    const cursor = start + emoji.length
    setText(nextText)
    updateTypingStatus(nextText)
    setNotice(null)
    setEmojiOpen(false)
    requestAnimationFrame(() => {
      textarea?.focus()
      textarea?.setSelectionRange(cursor, cursor)
    })
  }

  function rejectFiles(event: React.ClipboardEvent | React.DragEvent) {
    const files = 'clipboardData' in event ? event.clipboardData.files : event.dataTransfer.files
    if (files.length > 0) {
      event.preventDefault()
      setNotice('Chat is text-only — files and images are not allowed.')
    }
  }

  async function block() {
    try {
      await sendJSON('/api/blocks', { userId: otherId })
      onBlocked()
      await revalidateAll()
      toast.success(`${otherName} is blocked. You won't see each other anymore.`)
      router.push('/')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not block')
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-end gap-2 border-b border-border/20 px-4 py-2">
        {confirmBlock ? (
          <>
            <span className="text-sm">Block {otherName}?</span>
            <Button size="sm" variant="ghost" onClick={() => setConfirmBlock(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="destructive" onClick={block}>
              Yes, block
            </Button>
          </>
        ) : (
          <Button size="sm" variant="destructive" onClick={() => setConfirmBlock(true)}>
            <Ban data-icon="inline-start" />
            Block
          </Button>
        )}
      </div>
      <ol className="flex flex-1 flex-col gap-2 overflow-y-auto p-4" aria-live="polite">
        {messages.length === 0 && (
          <li className="m-auto text-center text-sm text-muted-foreground">{"It's mutual! Say hi to "}{otherName}.</li>
        )}
        {messages.map((m) => {
          const mine = m.senderId === meId
          return (
            <li
              key={m.id}
              className={`max-w-[80%] rounded-2xl border-2 border-border px-3 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap ${
                mine ? 'self-end rounded-br-sm bg-primary text-primary-foreground' : 'self-start rounded-bl-sm bg-card'
              }`}
            >
              <span>{m.text}</span>
              <time
                dateTime={new Date(m.createdAt).toISOString()}
                className={`mt-1 block text-[10px] leading-tight ${mine ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}
              >
                {formatMessageDateTime(m.createdAt)}
              </time>
            </li>
          )
        })}
        {data?.typing && (
          <li role="status" className="self-start rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
            {otherName} is typing…
          </li>
        )}
        <div ref={endRef} />
      </ol>
      <form
        className="flex flex-col gap-2 border-t-2 border-border p-3"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        {notice && (
          <p role="alert" className="text-xs text-destructive">
            {notice}
          </p>
        )}
        <div className="flex gap-2">
          <label htmlFor="chat-input" className="sr-only">
            Message
          </label>
          <textarea
            id="chat-input"
            ref={textareaRef}
            rows={1}
            maxLength={1000}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              updateTypingStatus(e.target.value)
            }}
            onPaste={rejectFiles}
            onDrop={rejectFiles}
            onDragOver={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                e.preventDefault()
                send()
              }
            }}
            placeholder="Type a message (text only)"
            className="min-h-10 flex-1 resize-none rounded-lg border-2 border-border bg-card px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
            <PopoverTrigger
              render={
                <Button type="button" variant="outline" size="icon" className="h-10 shrink-0 border-2" aria-label="Choose an emoji">
                  <Smile />
                </Button>
              }
            />
            <PopoverContent side="top" align="end" className="w-72 border-2 border-border ink-shadow">
              <p className="px-1 text-xs font-semibold">Choose an emoji</p>
              <div className="grid grid-cols-8 gap-1">
                {CHAT_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`Insert ${emoji}`}
                    title={emoji}
                    onClick={() => insertEmoji(emoji)}
                    className="flex size-8 items-center justify-center rounded-md text-lg hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <Button type="submit" className="h-auto border-2 border-border" disabled={!text.trim()}>
            Send
          </Button>
        </div>
      </form>
    </div>
  )
}
