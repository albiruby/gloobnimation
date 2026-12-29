import { stage } from '../../shared/stage.js';
import { Gumpo, EXPRESSIONS, POSES } from './gumpo.js';

stage(new Gumpo(), EXPRESSIONS, POSES, { look: 1.05, views: [1.02, 8.8], faces: [1.2, 6.9], poses: [1.42, 12.4] });
