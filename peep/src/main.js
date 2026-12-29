import { stage } from '../../shared/stage.js';
import { Peep, EXPRESSIONS, POSES } from './peep.js';

stage(new Peep(), EXPRESSIONS, POSES, { look: 1, views: [0.98, 8.8], faces: [1.32, 6.6], poses: [1, 10.4] });
