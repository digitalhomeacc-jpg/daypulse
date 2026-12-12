import {
  BookOpen,
  Coffee,
  Dices,
  Dumbbell,
  Flame,
  Hourglass,
  Moon,
  Music,
  Shield,
  Stethoscope,
  Target,
  Users,
  Wind,
} from 'lucide-react';

interface CategoryIconProps {
  name: string;
  className?: string;
}

export function CategoryIcon({ name, className = 'w-4 h-4' }: CategoryIconProps) {
  switch (name) {
    case 'stethoscope':
      return <Stethoscope className={className} />;
    case 'book-open':
      return <BookOpen className={className} />;
    case 'dumbbell':
      return <Dumbbell className={className} />;
    case 'music':
      return <Music className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'dices':
      return <Dices className={className} />;
    case 'moon':
      return <Moon className={className} />;
    case 'coffee':
      return <Coffee className={className} />;
    case 'wind':
      return <Wind className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'hourglass':
      return <Hourglass className={className} />;
    case 'shield':
      return <Shield className={className} />;
    default:
      return <Target className={className} />;
  }
}
