import { stage } from '../../shared/stage.js';
import { Bobble, EXPRESSIONS, POSES } from './bobble.js';

stage(new Bobble(), EXPRESSIONS, POSES, { look: 1.12, expr: 'grin', views: [1.14, 9.2], faces: [1.35, 7.4], poses: [1.3, 11.4] });
