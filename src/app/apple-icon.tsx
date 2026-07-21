import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#4338ca",
        }}
      >
        <div
          style={{
            display: "flex",
            width: 76,
            height: 76,
            borderRadius: "50%",
            border: "14px solid #ffffff",
            marginTop: 44,
            marginLeft: 44,
          }}
        />
        <div
          style={{
            display: "flex",
            position: "absolute",
            width: 17,
            height: 60,
            background: "#ffffff",
            borderRadius: 8,
            top: 108,
            left: 118,
            transform: "rotate(45deg)",
          }}
        />
      </div>
    ),
    { ...size }
  );
}
