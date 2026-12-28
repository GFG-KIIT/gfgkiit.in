"use client";

import { Stage } from "@/components/stage/Stage";
import { buildMetal } from "./scene";

export default function MetalStage() {
  return <Stage build={buildMetal} fov={21} />;
}
