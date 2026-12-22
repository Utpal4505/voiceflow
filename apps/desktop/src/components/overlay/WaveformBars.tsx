interface Props {
  volume?: number;
  isRecording?: boolean;
  barCount?: number;
  accent?: "coral";
}

const WEIGHTS = [
  0.4, 0.65, 0.9, 1.15, 1.4, 1.55, 1.35, 1.1, 0.85, 1.25, 1.0, 0.55,
];

export default function WaveformBars({
  volume = 0,
  isRecording = false,
  barCount = 12,
}: Props) {
  const weights = WEIGHTS.slice(0, barCount);

  return (
    <div className="flex h-4 items-center gap-[3px]">
      {weights.map((weight, i) => {
        const scale = isRecording
          ? Math.max(0.22, Math.min(1, volume * weight * 1.3))
          : 0.22;

        return (
          <div
            key={i}
            className={`h-full w-[2.5px] origin-center rounded-full transition-transform duration-75 ease-out will-change-transform ${
              isRecording ? "bg-[#FF5722]" : "bg-[#35353D]"
            }`}
            style={{
              transform: `scaleY(${scale})`,
              opacity: isRecording
                ? Math.max(0.55, Math.min(1, volume * 1.6 + 0.5))
                : 0.6,
            }}
          />
        );
      })}
    </div>
  );
}
