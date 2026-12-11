package com.master_thesis.maturity_assessment.memberimports;

import jakarta.validation.Validation;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.*;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import java.io.*;
import static org.junit.jupiter.api.Assertions.*;

class MemberWorkbookParserTest {
    MemberWorkbookParser parser=new MemberWorkbookParser(Validation.buildDefaultValidatorFactory().getValidator());
    static MockMultipartFile workbook(Object[] headers,Object[]... rows)throws Exception {
        try(var b=new XSSFWorkbook();var out=new ByteArrayOutputStream()) {
            var sheet=b.createSheet("Members");int n=0;
            for(Object[] values:java.util.stream.Stream.concat(java.util.stream.Stream.<Object[]>of(headers),java.util.Arrays.stream(rows)).toList()) {
                var r=sheet.createRow(n++);for(int i=0;i<values.length;i++) {
                    var cell=r.createCell(i);Object value=values[i];
                    if(value instanceof Boolean flag)cell.setCellValue(flag);else if(value instanceof Number number)cell.setCellValue(number.doubleValue());
                    else if(value!=null && value.toString().startsWith("="))cell.setCellFormula(value.toString().substring(1));else if(value!=null)cell.setCellValue(value.toString());
                }
            }
            b.write(out);return new MockMultipartFile("file","members.xlsx","application/octet-stream",out.toByteArray());
        }
    }
    static MockMultipartFile members(Object[]... rows)throws Exception{return workbook(new Object[]{"name","email","is_admin"},rows);}
    @Test void templateAndNormalizationPreserveSourceRowsAndStrictBooleans()throws Exception {
        var rows=parser.parse(workbook(new Object[]{" NAME ","Email","IS_ADMIN"},new Object[]{" A "," A@Example.Test ",null},new Object[]{" ",null,null},new Object[]{"B","b@example.test",true},new Object[]{"C","c@example.test",0},new Object[]{"D","d@example.test","TRUE"})).rows();
        assertEquals(4,rows.size());assertEquals("A",rows.getFirst().name());assertEquals("a@example.test",rows.getFirst().email());assertFalse(rows.getFirst().requestedAdmin());assertEquals(4,rows.get(1).rowNumber());assertTrue(rows.get(1).requestedAdmin());assertFalse(rows.get(2).requestedAdmin());assertTrue(rows.get(3).requestedAdmin());assertTrue(rows.stream().allMatch(r->r.errors().isEmpty()));
        assertEquals(java.util.List.of("NO_ROWS"),parser.parse(new MockMultipartFile("file","template.xlsx",null,parser.template())).errors());
    }
    @Test void rejectsFormulasAmbiguousBooleansAndInvalidFields()throws Exception {
        var rows=parser.parse(members(new Object[]{"=1+1","bad","yes"},new Object[]{"","",""},new Object[]{"Good","valid@example.test",2},new Object[]{"x".repeat(256),"a@example.test",false})).rows();
        assertTrue(rows.getFirst().errors().containsAll(java.util.List.of("FORMULA_NOT_ALLOWED","INVALID_NAME","INVALID_EMAIL","INVALID_BOOLEAN")));
        assertTrue(rows.get(1).errors().contains("INVALID_BOOLEAN"));assertTrue(rows.get(2).errors().contains("INVALID_NAME"));
    }
    @Test void rejectsMissingDuplicateHeadersAndWrongContent()throws Exception {
        for(var file:java.util.List.of(workbook(new Object[]{"name","email"}),workbook(new Object[]{"name"," NAME ","email","is_admin"}),new MockMultipartFile("file","a.xlsx",null,"garbage".getBytes()),new MockMultipartFile("file","a.xls",null,parser.template()),new MockMultipartFile("file","a.xlsx",null,new byte[0])))assertThrows(CodedResponseStatusException.class,()->parser.parse(file));
        try(var b=new XSSFWorkbook();var out=new ByteArrayOutputStream()){b.createSheet("Other");b.write(out);assertThrows(CodedResponseStatusException.class,()->parser.parse(new MockMultipartFile("file","a.xlsx",null,out.toByteArray())));}
    }
    @Test void enforcesIndependentCompressedAndNonblankRowLimits()throws Exception {
        ReflectionTestUtils.setField(parser,"maxBytes",10L);assertEquals("IMPORT_FILE_TOO_LARGE",assertThrows(CodedResponseStatusException.class,()->parser.parse(members(new Object[]{"Name","a@example.test",false}))).getErrorCode());
        ReflectionTestUtils.setField(parser,"maxBytes",5242880L);ReflectionTestUtils.setField(parser,"maxRows",1);
        assertEquals("IMPORT_TOO_MANY_ROWS",assertThrows(CodedResponseStatusException.class,()->parser.parse(members(new Object[]{"A","a@example.test",false},new Object[]{"B","b@example.test",false}))).getErrorCode());
    }
}
