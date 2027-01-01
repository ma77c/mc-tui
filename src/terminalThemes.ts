import type { ITheme } from "@xterm/xterm";
import type { Theme } from "./types";

const LIGHT: ITheme = {
  background: "#ffffff",
  foreground: "#333333",
  cursor: "#333333",
  selectionBackground: "#b5d5ff",
  selectionForeground: "#000000",
  black: "#000000",
  red: "#c4265e",
  green: "#00a250",
  yellow: "#a07d00",
  blue: "#2f5af3",
  magenta: "#a550a7",
  cyan: "#0096ab",
  white: "#f0f0f0",
  brightBlack: "#808080",
  brightRed: "#f44747",
  brightGreen: "#17b217",
  brightYellow: "#c4a500",
  brightBlue: "#6871ff",
  brightMagenta: "#cf55cf",
  brightCyan: "#00bfbf",
  brightWhite: "#ffffff",
};

const DARK: ITheme = {
  background: "#1f1f1f",
  foreground: "#dedede",
  cursor: "#dedede",
  selectionBackground: "#264f78",
  selectionForeground: "#ffffff",
  black: "#000000",
  red: "#f0506e",
  green: "#3fc56b",
  yellow: "#e5c07b",
  blue: "#6b9cff",
  magenta: "#d070d2",
  cyan: "#3cc4d6",
  white: "#d0d0d0",
  brightBlack: "#808080",
  brightRed: "#ff6b6b",
  brightGreen: "#5be37d",
  brightYellow: "#f5d76e",
  brightBlue: "#8fb2ff",
  brightMagenta: "#e68ae8",
  brightCyan: "#6ee0ee",
  brightWhite: "#ffffff",
};

export const TERMINAL_THEMES: Record<Theme, ITheme> = { light: LIGHT, dark: DARK };
