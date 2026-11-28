export function BotBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex max-w-[90%] flex-col sm:max-w-[80%] gap-3 self-start rounded-2xl rounded-bl-sm border-2 border-border bg-card p-4 text-base">
      {children}
    </div>
  );
}
