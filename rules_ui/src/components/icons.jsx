import React from 'react';
import {
  Package, ArrowCounterClockwise, ArrowLeft as PArrowLeft, ArrowRight as PArrowRight, ArrowSquareOut, ArrowUpRight as PArrowUpRight,
  ArrowsOut, BookOpenText, Bookmark as PBookmark, Briefcase as PBriefcase, Buildings, Cake as PCake, CaretDown, CaretLeft, CaretRight,
  CaretUp, CaretUpDown, Certificate as PCertificate, Check as PCheck, CheckCircle as PCheckCircle, Circle, CircleNotch, Clock as PClock,
  ClipboardText, CookingPot, Compass as PCompass, Copy as PCopy, Crosshair, DeviceMobile, DotsThree, DownloadSimple, Eye as PEye,
  EyeSlash, FilePlus, FileText as PFileText, FileXls, FileZip, Gear, Globe as PGlobe, GlobeHemisphereWest, Headset, IdentificationCard,
  Info, LinkSimple, ListChecks, MagicWand, MagnifyingGlass, MapPin, Moon, Pause as PPause, PencilSimple, Play as PPlay, Plus as PPlus,
  Path, QrCode, Question, Recycle, RocketLaunch, SealCheck, ShieldCheck as PShieldCheck, ShieldWarning, ShoppingBag as PShoppingBag,
  SidebarSimple, SignOut, Sparkle, SquaresFour, Storefront, Sun as PSun, Translate, Trash, TreeStructure, UploadSimple,
  User as PUser, UsersThree, Warning, WarningOctagon, X as PX, Lifebuoy,
} from '@phosphor-icons/react';

// One place for the icon set (Phosphor). Every icon carries a hover motion that fits its meaning;
// the motions themselves live in index.css (.ic-*). Names match the old imports so call sites stay unchanged.
const mk = (Cmp, motion = 'pop') => {
  const Icon = React.forwardRef(function Icon({ className, ...props }, ref) {
    return <Cmp ref={ref} aria-hidden="true" className={['ic', motion && `ic-${motion}`, className].filter(Boolean).join(' ')} {...props} />;
  });
  return Icon;
};

// Close / dismiss
export const X = mk(PX, 'turn'); export const XIcon = X;
// Search
export const Search = mk(MagnifyingGlass, 'tilt'); export const SearchIcon = Search;
// Direction and disclosure
export const ChevronRight = mk(CaretRight, 'right'); export const ChevronRightIcon = ChevronRight;
export const ChevronLeft = mk(CaretLeft, 'left');
export const ChevronDown = mk(CaretDown, 'down'); export const ChevronDownIcon = ChevronDown;
export const ChevronUpIcon = mk(CaretUp, 'up');
export const ChevronsUpDown = mk(CaretUpDown, 'pop');
export const ArrowRight = mk(PArrowRight, 'right');
export const ArrowLeft = mk(PArrowLeft, 'left');
export const ArrowUpRight = mk(PArrowUpRight, 'upright');
export const ExternalLink = mk(ArrowSquareOut, 'upright');
export const MoreHorizontal = mk(DotsThree, 'pop');
export const PanelLeftIcon = mk(SidebarSimple, 'left');
export const Maximize2 = mk(ArrowsOut, 'grow');
// State
export const Check = mk(PCheck, 'pop'); export const CheckIcon = Check;
export const CircleIcon = mk(Circle, 'pop');
export const CheckCircle = mk(PCheckCircle, 'pop'); export const CheckCircle2 = CheckCircle; export const CircleCheckIcon = CheckCircle;
export const InfoIcon = mk(Info, 'pop');
export const TriangleAlert = mk(Warning, 'wiggle'); export const AlertTriangle = TriangleAlert; export const TriangleAlertIcon = TriangleAlert;
export const OctagonXIcon = mk(WarningOctagon, 'wiggle');
export const ShieldAlert = mk(ShieldWarning, 'wiggle');
export const Loader2 = mk(CircleNotch, null); export const Loader2Icon = Loader2;
// Actions
export const Plus = mk(PPlus, 'turn');
export const Pencil = mk(PencilSimple, 'write');
export const Trash2 = mk(Trash, 'wiggle');
export const Copy = mk(PCopy, 'pop');
export const Eye = mk(PEye, 'pop');
export const EyeOff = mk(EyeSlash, 'pop');
export const RotateCcw = mk(ArrowCounterClockwise, 'spinback');
export const FilePlus2 = mk(FilePlus, 'pop');
export const Download = mk(DownloadSimple, 'down');
export const UploadFile = mk(UploadSimple, 'up');
export const Wand2 = mk(MagicWand, 'tilt');
export const Sparkles = mk(Sparkle, 'spin');
export const Play = mk(PPlay, 'right');
export const Pause = mk(PPause, 'pop');
export const LogOut = mk(SignOut, 'right');
export const CircleHelp = mk(Question, 'pop');
// Files
export const FileText = mk(PFileText, 'pop');
export const FileArchive = mk(FileZip, 'pop');
export const FileSpreadsheet = mk(FileXls, 'pop');
// Places and things
export const Globe = mk(PGlobe, 'spin');
export const World = mk(GlobeHemisphereWest, 'spin');
export const Smartphone = mk(DeviceMobile, 'wiggle');
export const Languages = mk(Translate, 'pop');
export const Translation = Languages;
export const Route = mk(Path, 'right');
export const Compass = mk(PCompass, 'spin');
export const Clock = mk(PClock, 'spin');
export const Marker = mk(MapPin, 'up');
export const Building = mk(Buildings, 'up');
export const Briefcase = mk(PBriefcase, 'pop');
export const User = mk(PUser, 'pop');
export const Sun = mk(PSun, 'spin');
export const Moon2 = mk(Moon, 'tilt');
export const Rocket = mk(RocketLaunch, 'launch');
export const ShoppingBag = mk(PShoppingBag, 'pop');
export const Bookmark = mk(PBookmark, 'pop');
// Link-type icons (completeness checklist)
export const Cake = mk(CookingPot, 'pop');
export const Leaf = mk(Recycle, 'spin');
export const Certificate = mk(PCertificate, 'pop');
export const Box = mk(Package, 'pop');
export const Book = mk(BookOpenText, 'pop');
export const Message = mk(Headset, 'pop');
export const Clipboard = mk(ClipboardText, 'pop');
export const ShieldCheck = mk(PShieldCheck, 'pop');
// Navigation (see nav.js)
export const Dashboard = mk(SquaresFour, 'pop');
export const Slideshow = mk(TreeStructure, 'pop');
export const Appstore = mk(QrCode, 'pop');
export const Catalogue = mk(Storefront, 'pop');
export const Checks = mk(ListChecks, 'pop');
export const LinkTypes = mk(LinkSimple, 'pop');
export const Fallback = mk(Lifebuoy, 'spin');
export const Target = Fallback;
export const Members = mk(UsersThree, 'pop');
export const Approved = mk(SealCheck, 'pop');
export const IdCard = mk(IdentificationCard, 'pop');
export const Settings = mk(Gear, 'spin');
