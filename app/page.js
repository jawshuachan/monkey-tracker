"use client";

import Image from "next/image";
import { useState } from "react";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { ModeToggle } from "@/components/ui/theme-toggle";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { CameraFeed } from "@/components/ui/camera-feed";

const DEFAULT_MONKEY = {
    id: "monkey_idle",
    label: "Monkey Idle",
    image: "/monkey_idle.webp",
};

export default function Home() {
  const [detectedMonkey, setDetectedMonkey] = useState(null);
  const activeMonkey = detectedMonkey ?? DEFAULT_MONKEY;

  return (
    <div className="font-sans grid grid-rows-[20px_1fr_20px] items-center justify-items-center min-h-screen p-8 pb-20 gap-20 sm:p-20">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h1 className="text-primary leading-tighter max-w-2xl text-4xl font-semibold tracking-tight text-balance lg:leading-[1.1] lg:font-semibold xl:text-5xl xl:tracking-tighter">
            Monkey Tracker
          </h1>
          <div className="items-center justify-items-center p-8 pb-20 gap-16 sm:p-20">
            <ModeToggle />
          </div>
        </div>
      </div>
      <main className="flex flex-col">
        <div className="flex items-center justify-between gap-10">
          <Card className="w-[300px] sm:w-[400px] lg:w-[500px]">
            <CardContent>
              <AspectRatio ratio={4 / 3} className="bg-muted rounded-lg">
                <CameraFeed onPoseChange={setDetectedMonkey} />
              </AspectRatio>
            </CardContent>
            <CardTitle className="text-center text-lg font-semibold">
              Video Feed
            </CardTitle>
          </Card>

          <Card className="w-[300px] sm:w-[400px] lg:w-[500px]">
            <CardContent className="space-y-3">
              <AspectRatio ratio={4 / 3} className="bg-muted rounded-lg">
                <Image
                  key={activeMonkey.id}
                  src={activeMonkey.image}
                  alt={activeMonkey.label}
                  fill
                  className="h-full w-full rounded-lg object-cover"
                />
              </AspectRatio>
              
            </CardContent>
            <CardTitle className="text-center text-lg font-semibold">
              Detected Monkey
            </CardTitle>
          </Card>
        </div>
      </main>

      <footer className="row-start-3 flex gap-[24px] flex-wrap items-center justify-center">
        <ol className="font-mono list-inside list-decimal text-sm/6 text-center sm:text-left">
          <li className="mb-2 tracking-[-.01em]">
            Allow camera access when prompted.
          </li>
          <li className="tracking-[-.01em]">
            See which monkeys you are classified as.
          </li>
        </ol>
      </footer>
    </div>
  );
}
