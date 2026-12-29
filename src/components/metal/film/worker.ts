import { player, type Order } from "./reel";

const hear = player((id) => postMessage(id));
addEventListener("message", (e: MessageEvent<Order>) => hear(e.data));
