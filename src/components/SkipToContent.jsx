export default function SkipToContent() {
  return (
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-[100] focus:rounded-lg focus:bg-background focus:p-3 focus:text-foreground">
      Skip to content
    </a>
  );
}
