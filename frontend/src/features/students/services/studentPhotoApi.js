import { api } from '../../../shared/lib/api';
import {invalidatePhoto} from '../../../shared/lib/photoVersion';

export async function uploadStudentPhoto(studentId,file){const result=await api(`/students/${studentId}/photo`,{method:'PUT',body:file});invalidatePhoto(result.photo);return result;}
