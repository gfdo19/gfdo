import { useState, useEffect, useCallback } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getDriveImageUrl } from "@/lib/driveImage";

interface Banner {
  id: string;
  imageUrl: string;
  title: string;
  link: string;
  active: boolean;
}

interface BannerCarouselProps {
  banners: Banner[];
  slideInterval?: number;
}

const BannerCarousel = ({ banners, slideInterval = 5000 }: BannerCarouselProps) => {
  const activeBanners = banners.filter(b => b.active !== false);
  const [current, setCurrent] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);

  const goTo = useCallback((index: number) => {
    if (isTransitioning) return;
    setIsTransitioning(true);
    setCurrent(index);
    setTimeout(() => setIsTransitioning(false), 500);
  }, [isTransitioning]);

  const next = useCallback(() => {
    goTo((current + 1) % activeBanners.length);
  }, [current, activeBanners.length, goTo]);

  const prev = useCallback(() => {
    goTo((current - 1 + activeBanners.length) % activeBanners.length);
  }, [current, activeBanners.length, goTo]);

  // Auto-slide every 5 seconds
  useEffect(() => {
    if (activeBanners.length <= 1) return;
    const timer = setInterval(next, slideInterval);
    return () => clearInterval(timer);
  }, [next, activeBanners.length, slideInterval]);

  if (activeBanners.length === 0) return null;

  const resolveUrl = (url: string) => {
    if (url.includes("drive.google.com") || url.includes("googleusercontent")) {
      return getDriveImageUrl(url);
    }
    return url;
  };

  return (
    <div className="relative rounded-2xl overflow-hidden mb-4 animate-fade-in shadow-lg border border-border/50">
      {/* Slides */}
      <div className="relative aspect-[16/7] bg-muted">
        {activeBanners.map((banner, i) => {
          const imgUrl = resolveUrl(banner.imageUrl);
          const content = (
            <div
              key={banner.id}
              className="absolute inset-0 transition-all duration-500 ease-out"
              style={{
                opacity: i === current ? 1 : 0,
                transform: i === current ? "scale(1)" : "scale(1.03)",
                pointerEvents: i === current ? "auto" : "none",
              }}
            >
              <img
                src={imgUrl}
                alt={banner.title || "ব্যানার"}
                className="w-full h-full object-cover"
                loading={i === 0 ? "eager" : "lazy"}
              />
              {banner.title && (
                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent px-4 py-3">
                  <p className="text-white text-sm font-semibold drop-shadow-md">{banner.title}</p>
                </div>
              )}
            </div>
          );

          if (banner.link) {
            return (
              <a key={banner.id} href={banner.link} target="_blank" rel="noopener noreferrer" className="absolute inset-0">
                {content}
              </a>
            );
          }
          return content;
        })}
      </div>

      {/* Navigation arrows */}
      {activeBanners.length > 1 && (
        <>
          <button
            onClick={prev}
            className="absolute left-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-sm transition-all hover:bg-black/50 active:scale-95"
            aria-label="আগের ব্যানার"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={next}
            className="absolute right-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-sm transition-all hover:bg-black/50 active:scale-95"
            aria-label="পরের ব্যানার"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          {/* Dots */}
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5">
            {activeBanners.map((_, i) => (
              <button
                key={i}
                onClick={() => goTo(i)}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === current ? "w-5 bg-white" : "w-1.5 bg-white/50"
                }`}
                aria-label={`স্লাইড ${i + 1}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default BannerCarousel;
