export function AppFooter() {
  return (
    <footer className="flex h-(--shell-footer-height) shrink-0 items-center justify-between gap-4 border-t px-4 text-xs text-muted-foreground sm:px-6">
      <p className="shrink-0">© {new Date().getFullYear()} Balcão</p>
    </footer>
  );
}
