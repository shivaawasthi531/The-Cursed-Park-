export interface Vec3 { x: number; y: number; z: number }
export interface PlayerState { position: Vec3; crouching: boolean; running: boolean; hidden: boolean }
export interface HideSpot {
  x: number;
  z: number;
  insideX?: number;
  insideZ?: number;
  facingYaw?: number;
  setDoorOpen?: (open: boolean) => void;
}
