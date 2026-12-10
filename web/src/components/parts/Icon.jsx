// Small line icons, drawn in the text colour. Used only where an icon carries meaning
// (pass/fail, run, add, remove, back); no decorative icons.
const paths = {
	check: "M3 8.5l3.2 3L13 4.5",
	close: "M4 4l8 8M12 4l-8 8",
	"chevron-left": "M10 3.5L5.5 8l4.5 4.5",
	"chevron-down": "M3.5 6l4.5 4.5L12.5 6",
	play: "M5 3.5v9l7.5-4.5z",
	plus: "M8 3v10M3 8h10",
	upload: "M8 12V3.5M4.5 7L8 3.5 11.5 7M3 13h10",
	warning: "M8 2.5l6 11H2zM8 7v3M8 11.8v.2",
	error: "M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4",
	info: "M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM8 7.2V11M8 4.8v.2",
};

export default function Icon({ name, size = 16, className = "", title }) {
	return (
		<svg
			width={size}
			height={size}
			viewBox='0 0 16 16'
			fill={name === "play" ? "currentColor" : "none"}
			stroke='currentColor'
			strokeWidth='1.4'
			strokeLinecap='round'
			strokeLinejoin='round'
			className={`shrink-0 ${className}`}
			aria-hidden={title ? undefined : true}
			role={title ? "img" : undefined}
		>
			{title && <title>{title}</title>}
			<path d={paths[name]} />
		</svg>
	);
}
