import {
    Accessibility, Armchair, BadgeIndianRupee, BedDouble, BriefcaseBusiness, Building2, CalendarClock, Cctv, ChartNoAxesCombined, CircleParking, ClipboardCheck, ConciergeBell,
    Coffee, DoorOpen, FileText, FolderOpen, GlassWater, Handshake, Headset, Languages, Laptop, LayoutDashboard, LockKeyhole, MapPin,
    MessageSquare, Monitor, MoveRight, Network, Nfc, NotebookPen, Package, Paintbrush, PencilRuler, Phone, PhoneCall, Plug,
    Presentation, Printer, ReceiptIndianRupee, Route, Scale, SearchCheck, ShieldCheck, Signpost, Snowflake, SquarePen, TrainFront, UsersRound, Wallet, Wifi, Wrench, Zap,
} from 'lucide-react';

const amenities = {
    wifi: Wifi, 'meeting-rooms': UsersRound, parking: CircleParking, 'power-backup': Zap,
    cafeteria: Coffee, security: ShieldCheck, 'air-conditioning': Snowflake,
    'ergonomic-chairs': Armchair, printing: Printer, whiteboard: SquarePen,
    'video-conferencing': Monitor, 'phone-booths': Phone, 'accessible-entry': Accessibility,
    'drinking-water': GlassWater, lockers: LockKeyhole, reception: ConciergeBell,
    'conference-room': Presentation,
    'concierge-services': Headset,
    'workstations': Monitor,
    'flexible-office-hours': CalendarClock,
    'mail-courier-handling': Package,
    'office-supplies': NotebookPen,
    'it-support': Wrench,
    'shared-lounge': Armchair,
    'community-management': UsersRound,
    'business-address': MapPin,
    'cctv-access-control': Cctv,
    'sound-insulated-ac': Snowflake,
    'on-site-staff': UsersRound,
    'micro-roasted-coffee': Coffee,
    'housekeeping': Paintbrush,
    'stocked-pantries': Coffee,
    'networking-events': Handshake,
    'private-network': Network,
    'cabin-nameplate': Signpost,
    'dedicated-phone-line': PhoneCall,
    'rfid-cabin-entry': Nfc,
    'reception-nameplate': Building2,
    'filing-cabinets': FolderOpen,
    'intercom': Phone,
    'office-assistant': BriefcaseBusiness,
    'attendance-tracking': ClipboardCheck,
    'business-registration-gst': FileText,
    'business-support': BriefcaseBusiness,
    'audit-tax-support': BadgeIndianRupee,
    'interior-design-consulting': PencilRuler,
    'computer-rental': Laptop,
    'legal-support': Scale,
    'interpretation': Languages,
    'recruitment': UsersRound,
};
const perks = {calendar: CalendarClock, pricing: ReceiptIndianRupee, matching: SearchCheck,
    location: MapPin, tour: DoorOpen, conversation: MessageSquare, community: Network, dashboard: LayoutDashboard,
    plug: Plug, cost: Wallet, bills: FileText, move: MoveRight, maintenance: Wrench, transport: TrainFront,
    growth: ChartNoAxesCombined, parking: CircleParking, business: Building2, venues: BedDouble, connections: Route,
};

export function AmenityIcon({slug, ...props}) {
    const Icon = amenities[slug] || ShieldCheck;
    return <Icon aria-hidden="true" strokeWidth={1.5} {...props}/>;
}
export function PerkIcon({name, ...props}) {
    const Icon = perks[name] || UsersRound;
    return <Icon aria-hidden="true" strokeWidth={1.5} {...props}/>;
}
