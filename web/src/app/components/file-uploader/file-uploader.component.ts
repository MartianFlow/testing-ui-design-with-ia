import { Component, input, output, signal, viewChild, ElementRef } from '@angular/core';

@Component({
  selector: 'app-file-uploader',
  standalone: true,
  templateUrl: './file-uploader.component.html',
  styleUrl: './file-uploader.component.scss',
})
export class FileUploaderComponent {
  accept = input<string>('');
  label = input<string>('');

  fileSelected = output<File>();

  dragging = signal(false);
  uploading = signal(false);

  fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  openPicker() {
    this.fileInput()?.nativeElement.click();
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDragLeave() {
    this.dragging.set(false);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(false);
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      this.fileSelected.emit(files[0]);
    }
  }

  onFileChange(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.fileSelected.emit(input.files[0]);
      input.value = '';
    }
  }
}
