export default function BrandMark({ large = false }) {
  return (
    <div
      className={`${large ? "h-12 w-12 rounded-md" : "h-8 w-8 rounded"} flex shrink-0 items-center justify-center bg-light-primary ${
        large ? "shadow-sm" : ""
      }`}
      aria-hidden="true"
    >
      <svg
        width={large ? 26 : 18}
        height={large ? 26 : 18}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {large ? (
          <>
            <path
              d="M6 3.5C6 2.94772 6.44772 2.5 7 2.5H13.5L18.5 7.5V19.5C18.5 20.0523 18.0523 20.5 17.5 20.5H7C6.44772 20.5 6 20.0523 6 19.5V3.5Z"
              stroke="#FFFFFF"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M13.5 2.5V7.5H18.5"
              stroke="#FFFFFF"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M9 12.5H14.5M9 16H12.5"
              stroke="#FFFFFF"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M17.5 14L18.3 15.7L20 16.5L18.3 17.3L17.5 19L16.7 17.3L15 16.5L16.7 15.7L17.5 14Z"
              fill="#DAD7FF"
            />
          </>
        ) : (
          <>
            <path
              d="M7 3H14L19 8V20C19 20.5523 18.5523 21 18 21H7C6.44772 21 6 20.5523 6 20V4C6 3.44772 6.44772 3 7 3Z"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M14 3V8H19"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M9.5 13H15.5M9.5 16.5H13.5"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </>
        )}
      </svg>
    </div>
  );
}
