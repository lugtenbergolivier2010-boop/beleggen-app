/** A short confirmation that every screen can ask for and App shows. */
type Listener = (text: string) => void;
let listener: Listener = () => {};
export const onSay = (f: Listener) => { listener = f; return () => { listener = () => {}; }; };
export const say = (text: string) => listener(text);
