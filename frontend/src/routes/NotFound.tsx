import { motion } from "motion/react";
import { Link } from "react-router";
import { Backdrop } from "@/components/Backdrop";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <Backdrop />
      <div>
        <motion.p
          className="font-display text-[7rem] font-bold leading-none text-gradient sm:text-[9rem]"
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: [0, -10, 0], opacity: 1 }}
          transition={{ y: { repeat: Infinity, duration: 4, ease: "easeInOut" }, opacity: { duration: 0.4 } }}
        >
          404
        </motion.p>
        <h1 className="mt-2 text-2xl font-bold">This page drained away</h1>
        <p className="mt-2 text-muted">The link may be old, or the page moved.</p>
        <div className="mt-6 flex justify-center gap-2">
          <Button asChild>
            <Link to="/app">Go to the app</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link to="/">Home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
