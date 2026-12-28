import type { Album, Photo } from "./types";

/** Photos from gfgkiit.in/gallery, resized. Captions say only what can be seen. Best one first: it's the cover. */
const shot = (file: string, alt: string, caption?: string, width = 2000, height = 1333): Photo => ({ src: `/memories/${file}.webp`, width, height, alt, caption });

/** By event slug. Every finished event gets an album; one without photos here shows an empty print until some are added. */
export const photos: Record<string, Photo[]> = {
  "genesis-2k24": [
    shot("genesis-2k24/10", "Four people in armchairs on stage, one speaking into a microphone, with the Genesis 2K24 screen behind them", "The panel"),
    shot("genesis-2k24/7", "The Genesis 2K24 title screen glowing in a dark auditorium", "The big screen"),
    shot("genesis-2k24/4", "Two students at a KIIT University podium beside a small Red Bull fridge", "At the podium"),
    shot("genesis-2k24/12", "Rows of people in the auditorium, the front row leaning in to listen", "Front row", 1280, 853),
    shot("genesis-2k24/5", "A speaker in a blue suit, mid-sentence, holding a microphone", "On stage"),
    shot("genesis-2k24/2", "A guest in a cap being handed a bouquet of pink flowers", "Flowers for a guest"),
    shot("genesis-2k24/1", "The auditorium seen from the front, most seats filled", "The view from the stage"),
    shot("genesis-2k24/6", "A speaker in a lilac shirt reading from a sheet of paper into a microphone", "Notes in hand"),
    shot("genesis-2k24/11", "People in dark clothes and lanyards seated along the front rows", "Down the front rows"),
    shot("genesis-2k24/3", "A guest in a lilac shirt being handed a yellow bouquet", "And more flowers"),
    shot("genesis-2k24/8", "The full auditorium with its ceiling lights on", "Back of the hall"),
    shot("genesis-2k24/9", "About fifty people posing together on the stage", "Everyone on one stage"),
  ],
  relaython: [
    shot("relaython/5", "The team in black chapter T-shirts lined up in front of a whiteboard", "The team"),
    shot("relaython/2", "A bright room of round tables, every seat taken", "Every table taken"),
    shot("relaython/4", "Three people at a table with their bags, one making a hand sign", "One team, one purple bottle"),
    shot("relaython/1", "Two members checking something on a laptop", "Two on one laptop"),
    shot("relaython/3", "The room of teams at work, with a blurred Red Bull box in front", "Laptops, and a box of Red Bull"),
    shot("relaython/6", "A member in a cap holding up a sheet of paper, with a QR code on the screen behind", "Paper still works"),
  ],
};

/** Albums that don't belong to an event on the calendar. */
export const extraAlbums: Album[] = [
  {
    slug: "gbm", title: "General body meeting",
    text: ["Out on the steps, under the palm trees."],
    photos: [
      shot("gbm/5", "A member talking to people sitting on red steps under palm trees, most of them laughing", "Somebody said something funny"),
      shot("gbm/2", "A member in a cap speaking while a row of others sits on a wall behind", "Cap on, sleeves down"),
      shot("gbm/1", "A row of members standing in front of a seated crowd", "Standing up front", 1334, 2000),
      shot("gbm/3", "A member with a lanyard speaking to people sitting on the ground", "Talking to the front row"),
      shot("gbm/4", "A smiling member standing in front of a row of friends", "All smiles"),
      shot("gbm/6", "A member talking against a dark red wall as the light goes", "After dark", 2000, 1292),
    ],
  },
  {
    slug: "around", title: "Around the chapter",
    text: ["Good ones that don't belong to one event."],
    photos: [
      shot("around/1", "A circle of fists touching in the middle, seen from above", "All in", 654, 869),
      shot("around/2", "Three members with microphones watching something off to the side", "Mics ready"),
    ],
  },
];
