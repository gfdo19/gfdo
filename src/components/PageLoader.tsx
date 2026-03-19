const PageLoader = () => (
  <div className="min-h-screen bg-background flex items-center justify-center">
    <div className="flex flex-col items-center gap-4 animate-fade-in">
      <div className="relative w-16 h-16 flex items-center justify-center">
        {/* Outer rotating ring */}
        <div className="absolute inset-0 rounded-full border-[3px] border-primary/15 animate-[spin_3s_linear_infinite]" />
        <div className="absolute inset-0 rounded-full border-[3px] border-transparent border-t-primary animate-[spin_1s_ease-in-out_infinite]" />
        {/* Middle pulsing ring */}
        <div className="absolute inset-2 rounded-full border-[2px] border-transparent border-b-primary/50 animate-[spin_1.5s_ease-in-out_infinite_reverse]" />
        {/* Inner dot */}
        <div className="w-3 h-3 rounded-full bg-primary animate-[pulse_1.5s_ease-in-out_infinite]" />
      </div>
      <p className="text-xs text-muted-foreground font-medium tracking-wide">লোড হচ্ছে...</p>
    </div>
  </div>
);

export default PageLoader;
