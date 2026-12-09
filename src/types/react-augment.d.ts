import "react";

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface InputHTMLAttributes<T> {
    /** Non-standard directory picker attribute supported by Chromium/WebKit. */
    webkitdirectory?: string;
    /** Legacy alias used by some browsers. */
    directory?: string;
  }
}
