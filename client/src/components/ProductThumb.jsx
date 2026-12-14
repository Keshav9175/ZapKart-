// A product picture. Our products usually have no image yet, so we fall back to
// a coloured tile with the first letter of the name. The colour is picked from the
// name, so the same product always gets the same colour.
// Class names are written out in full so Tailwind can find them.
const TINTS = [
  { bg: "from-[#fbdde6]", text: "text-[#a3324f]" },
  { bg: "from-[#fddcd2]", text: "text-[#b03a1e]" },
  { bg: "from-[#fce7cc]", text: "text-[#9a5b00]" },
  { bg: "from-[#dcefd3]", text: "text-[#2f6b1f]" },
  { bg: "from-[#d3ecf5]", text: "text-[#1e6380]" },
  { bg: "from-[#fbebc6]", text: "text-[#8a5800]" },
];

function ProductThumb({ name = "", image, className = "size-14 rounded-xl", letterClass = "text-xl" }) {
  const tint = TINTS[(name.charCodeAt(0) || 0) % TINTS.length];

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden bg-linear-to-br ${tint.bg} to-white shadow-[inset_0_1px_0_rgb(255_255_255/0.9)] ${className}`}
    >
      {image ? (
        <img src={image} alt={name} loading="lazy" className="size-full object-contain p-[12%]" />
      ) : (
        <span aria-hidden="true" className={`font-bold drop-shadow-sm ${tint.text} ${letterClass}`}>
          {name.charAt(0).toUpperCase()}
        </span>
      )}
    </div>
  );
}

export default ProductThumb;
